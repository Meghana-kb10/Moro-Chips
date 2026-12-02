import { useEffect, useMemo, useRef, useState } from 'react'
import { apiFetch } from '../api/client'
import { Icon } from '../components/Icons'
import { DECODER_ENTRIES } from '../data/moroData'
import '../styles/oils-taste.css'
import {
  HERO_IMAGE,
  HERO_NAMKEEN_IMAGE,
  HERO_SPREAD_IMAGE,
  PRODUCT_IMAGES,
} from '../data/productImages'
import type { DecoderEntry, Page } from '../types'

interface OilCandidateSpec {
  id: string
  index: string
  name: string
  origin: string
  verdictLabel: string
  verdictTone: 'approved' | 'rejected' | 'caution'
  photo: string
  photoAlt: string
  smokePointMin: number
  smokePointMax: number
  mufaPct: number
  pufaPct: number
  sfaPct: number
  projectedSfaAt12Pct: number
  stability: string
  headline: string
  engineeringNote: string
}

const OIL_CANDIDATES: OilCandidateSpec[] = [
  {
    id: 'groundnut',
    index: '01',
    name: 'Rajkot Wood-Pressed Groundnut',
    origin: 'Saurashtra, Gujarat · Pressed under 45°C',
    verdictLabel: 'Primary oil · 10–13% mist',
    verdictTone: 'approved',
    photo: HERO_IMAGE,
    photoAlt: 'MORO air-popped plantain chips coated with wood-pressed groundnut oil',
    smokePointMin: 160,
    smokePointMax: 180,
    mufaPct: 48,
    pufaPct: 32,
    sfaPct: 17,
    projectedSfaAt12Pct: 1.9,
    stability: '6–9 months ambient',
    headline: 'Keeps Vitamin E intact without tropical saturated fat.',
    engineeringNote:
      'Misted at 58°C after air-popping—130°C below deep-frying vats. Natural tocopherols stay active while masala sticks evenly without greasy fingers.',
  },
  {
    id: 'sesame',
    index: '02',
    name: 'Erode Chekku White Sesame',
    origin: 'Erode, Tamil Nadu · Dedicated nut-free line',
    verdictLabel: 'Peanut-free SKUs',
    verdictTone: 'approved',
    photo: PRODUCT_IMAGES[3],
    photoAlt: 'MORO peanut-free white sesame curry leaf plantain chips pouch',
    smokePointMin: 160,
    smokePointMax: 177,
    mufaPct: 41,
    pufaPct: 44,
    sfaPct: 15,
    projectedSfaAt12Pct: 1.7,
    stability: '9–18 months natural stability',
    headline: 'Self-preserving sesamol antioxidants for 180-day crunch.',
    engineeringNote:
      'Pressed on dedicated stone mills with zero peanut cross-contact. Sesamin polyphenols slow oxidation cleanly so our packs never need synthetic TBHQ.',
  },
  {
    id: 'sunflower',
    index: '03',
    name: 'Cold-Pressed Sunflower Oil',
    origin: 'Unrefined omega-6 linoleic grade',
    verdictLabel: 'Left out of MORO',
    verdictTone: 'rejected',
    photo: HERO_NAMKEEN_IMAGE,
    photoAlt: 'MORO baked millet bhujia formulated without unstable sunflower oil',
    smokePointMin: 107,
    smokePointMax: 160,
    mufaPct: 20,
    pufaPct: 65,
    sfaPct: 12,
    projectedSfaAt12Pct: 1.4,
    stability: '2–3 months before stale taste',
    headline: 'Porous crisps expose 65% polyunsaturated fats to oxygen.',
    engineeringNote:
      'Even unrefined cold-pressed sunflower oil goes rancid in 8–12 weeks when sprayed across porous crisp surfaces, failing our peroxide checks.',
  },
  {
    id: 'coconut',
    index: '04',
    name: 'Virgin Coconut Oil (Savory Line)',
    origin: '82% saturated lauric profile',
    verdictLabel: 'Fails FoPNL fat limit',
    verdictTone: 'caution',
    photo: PRODUCT_IMAGES[4],
    photoAlt: 'MORO roasted millet bhujia formulated to pass low saturated fat limits',
    smokePointMin: 175,
    smokePointMax: 200,
    mufaPct: 7,
    pufaPct: 2,
    sfaPct: 82,
    projectedSfaAt12Pct: 9.8,
    stability: '18+ months saturated',
    headline: 'Even a 12% spray trips mandatory red HIGH FAT warnings.',
    engineeringNote:
      'Because coconut oil is ~82% saturated fat, coating snacks at 12% pushes saturated fat to 9.8g/100g—more than twice India’s red hexagon limit.',
  },
]

const CATEGORIES: ('All' | DecoderEntry['category'])[] = [
  'All',
  'Oils',
  'Additives',
  'FoPNL Guide',
]

const STATEMENT_WORDS =
  'We pay ₹265 a litre for wood-pressed Rajkot groundnut and Erode sesame instead of ₹92 palmolein—so every bite tastes like roasted spice, not fryer grease.'.split(
    ' ',
  )

export function DecoderPage({ go }: { go: (page: Page) => void }) {
  const [selectedOilId, setSelectedOilId] = useState<string>('groundnut')
  const [processTempC, setProcessTempC] = useState<number>(58)
  const [category, setCategory] = useState<'All' | DecoderEntry['category']>('All')
  const [query, setQuery] = useState('')
  const [expandedId, setExpandedId] = useState<string>('cp-groundnut')
  const [liveSkuMap, setLiveSkuMap] = useState<Record<string, string[]>>({})
  const [wordProgress, setWordProgress] = useState<number>(0)
  const statementRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    let active = true
    apiFetch<{
      skuBreakdowns?: { sku: string; name: string; oil_type: string; oil_spray_pct: number }[]
    }>('/api/ingredients')
      .then((res) => {
        if (!active || !res?.skuBreakdowns) return
        const grouped: Record<string, string[]> = { groundnut: [], sesame: [] }
        for (const row of res.skuBreakdowns) {
          const label = `${row.name} (${row.oil_spray_pct}%)`
          if (row.oil_type === 'SESAME') grouped.sesame.push(label)
          else grouped.groundnut.push(label)
        }
        setLiveSkuMap(grouped)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  // Dealt Moment: Word-Highlight scroll progression across the brand manifesto
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setWordProgress(1)
      return
    }
    let raf = 0
    const update = () => {
      raf = 0
      const el = statementRef.current
      if (!el) return
      const rect = el.getBoundingClientRect()
      const vh = window.innerHeight || 844
      const raw = (vh * 0.85 - rect.top) / Math.max(1, vh * 0.55)
      setWordProgress(Math.max(0.15, Math.min(1, raw)))
    }
    const onScroll = () => {
      if (!raf) raf = window.requestAnimationFrame(update)
    }
    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      if (raf) window.cancelAnimationFrame(raf)
    }
  }, [])

  const activeOil =
    OIL_CANDIDATES.find((o) => o.id === selectedOilId) || OIL_CANDIDATES[0]

  const isAboveSmoke = processTempC > activeOil.smokePointMin
  const isDeepFry = processTempC >= 165
  const thermalStatus = isDeepFry
    ? '190°C Deep-Fry Vat — Smoke & oxidation stress above oil tolerance'
    : isAboveSmoke
      ? `${processTempC}°C Approaching Smoke Point (${activeOil.smokePointMin}°C)`
      : `${processTempC}°C Gentle Drum Mist — Polyphenols & Vitamin E preserved`

  const visibleEntries = useMemo(() => {
    const q = query.trim().toLowerCase()
    return DECODER_ENTRIES.filter((item) => {
      if (category !== 'All' && item.category !== category) return false
      if (!q) return true
      return (
        item.term.toLowerCase().includes(q) ||
        (item.code && item.code.toLowerCase().includes(q)) ||
        item.summary.toLowerCase().includes(q) ||
        item.detail.toLowerCase().includes(q)
      )
    })
  }, [category, query])

  const linkedSkus = liveSkuMap[activeOil.id] || []

  return (
    <main className="oils-taste-shell">
      {/* Screen 1 — Hero (Bright Photograph-Led Editorial Composition with Line Entrance) */}
      <section className="oils-taste-hero" aria-label="Cold-pressed cooking oils overview">
        <div className="oils-wrap oils-hero-grid">
          <div className="oils-hero-copy">
            <p className="oils-kicker">OUR COOKING OILS · RAJKOT & ERODE</p>
            <h1>
              <span className="oils-line-mask">
                <span className="oils-line-rise d1">Groundnut and sesame</span>
              </span>
              <span className="oils-line-mask">
                <span className="oils-line-rise d2">pressed cool—never</span>
              </span>
              <span className="oils-line-mask">
                <span className="oils-line-rise d3">fried in palm oil.</span>
              </span>
            </h1>
            <p className="oils-hero-lead oils-enter-fade">
              Typical bagged snacks soak up 35% refined palmolein in 190°C factory fryers. MORO
              air-pops plantains and millets first, then lightly mists raw chekku oil inside a 58°C
              tumbler—cutting saturated fat below 2.2g per 100g.
            </p>
            <div className="oils-hero-actions oils-enter-fade">
              <button
                type="button"
                className="oils-btn-primary"
                onClick={() =>
                  document.getElementById('oil-lab-stage')?.scrollIntoView({ behavior: 'smooth' })
                }
              >
                Compare four oils <Icon name="arrow" size={16} />
              </button>
              <button type="button" className="oils-link-action" onClick={() => go('trace')}>
                Verify a batch lab report
              </button>
            </div>
          </div>

          <div className="oils-hero-photo-frame">
            <img
              src={HERO_SPREAD_IMAGE}
              alt="MORO zero-palm-oil air-popped chips and cold-pressed roasted namkeen spread"
            />
          </div>
        </div>
      </section>

      {/* Screen 2 — Dealt Moment 1: Photo-Led Interactive Oil & Heat Lab */}
      <section id="oil-lab-stage" className="oils-taste-comparator" aria-label="Oil comparison stage">
        <div className="oils-wrap">
          <div className="oils-section-head">
            <p className="oils-kicker">KITCHEN OIL SELECTION</p>
            <h2>Compare four Indian oils side by side.</h2>
          </div>

          <div className="oils-comparator-grid">
            <div className="oils-rail" role="tablist" aria-label="Select oil candidate">
              {OIL_CANDIDATES.map((oil) => {
                const selected = oil.id === activeOil.id
                return (
                  <button
                    key={oil.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    className={`oils-rail-btn ${selected ? 'is-selected' : ''}`}
                    onClick={() => setSelectedOilId(oil.id)}
                  >
                    <span className="oils-rail-idx tabular">{oil.index}</span>
                    <div>
                      <strong>{oil.name}</strong>
                      <small>{oil.verdictLabel}</small>
                    </div>
                    <Icon name="chevron" size={16} />
                  </button>
                )
              })}
            </div>

            <div className="oils-stage-body" key={activeOil.id}>
              <div className="oils-stage-photo-wrap">
                <img src={activeOil.photo} alt={activeOil.photoAlt} />
              </div>

              <div className="oils-stage-details">
                <div className="oils-stage-header">
                  <div>
                    <p className="oils-kicker">{activeOil.origin}</p>
                    <h3>{activeOil.headline}</h3>
                  </div>
                  <span className={`oils-verdict-badge tone-${activeOil.verdictTone}`}>
                    {activeOil.verdictLabel}
                  </span>
                </div>

                <p className="oils-stage-desc">{activeOil.engineeringNote}</p>

                <div className="oils-fatty-block">
                  <div className="oils-fatty-top">
                    <span>Fatty-acid breakdown</span>
                    <span className="tabular">
                      MUFA {activeOil.mufaPct}% · PUFA {activeOil.pufaPct}% · SFA {activeOil.sfaPct}%
                    </span>
                  </div>
                  <div className="oils-fatty-bar" aria-hidden="true">
                    <span className="bar-mufa" style={{ width: `${activeOil.mufaPct}%` }} />
                    <span className="bar-pufa" style={{ width: `${activeOil.pufaPct}%` }} />
                    <span className="bar-sfa" style={{ width: `${activeOil.sfaPct}%` }} />
                  </div>
                  <div className="oils-fatty-legend">
                    <span><i className="bar-mufa" /> Stable MUFA</span>
                    <span><i className="bar-pufa" /> Fragile PUFA</span>
                    <span className="tabular">
                      <i className="bar-sfa" /> Sat. fat ({activeOil.projectedSfaAt12Pct}g/100g @ 12%)
                    </span>
                  </div>
                </div>

                <div className="oils-heat-box">
                  <div className="oils-heat-top">
                    <label htmlFor="oils-temp-slider">
                      Cook temperature: <b className="tabular">{processTempC}°C</b>
                    </label>
                    <div className="oils-heat-pills">
                      {[
                        { temp: 58, label: '58°C Mist' },
                        { temp: 120, label: '120°C Kettle' },
                        { temp: 190, label: '190°C Fry Vat' },
                      ].map((p) => (
                        <button
                          key={p.temp}
                          type="button"
                          className={processTempC === p.temp ? 'is-active' : ''}
                          onClick={() => setProcessTempC(p.temp)}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <input
                    id="oils-temp-slider"
                    type="range"
                    min={40}
                    max={210}
                    value={processTempC}
                    onChange={(e) => setProcessTempC(Number(e.target.value))}
                  />
                  <div
                    className={`oils-heat-note ${
                      isDeepFry ? 'danger' : isAboveSmoke ? 'warn' : 'safe'
                    }`}
                  >
                    <span>{thermalStatus}</span>
                    <b className="tabular">
                      Smoke point {activeOil.smokePointMin}–{activeOil.smokePointMax}°C
                    </b>
                  </div>
                </div>

                {linkedSkus.length > 0 && (
                  <div className="oils-sku-row">
                    <span>Used in:</span>
                    {linkedSkus.map((label) => (
                      <button key={label} type="button" onClick={() => go('shop')}>
                        {label} →
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Screen 3 — Dealt Moment 2: Scroll Word-Highlight Editorial Statement */}
      <section className="oils-statement-band" ref={statementRef} aria-label="Our oil cost promise">
        <div className="oils-wrap">
          <p className="oils-kicker">WHY WE SWITCHED OILS</p>
          <blockquote className="oils-word-highlight">
            {STATEMENT_WORDS.map((word, idx) => {
              const threshold = (idx + 1) / STATEMENT_WORDS.length
              const lit = wordProgress >= threshold * 0.92
              return (
                <span key={`${word}-${idx}`} className={lit ? 'is-lit' : ''}>
                  {word}{' '}
                </span>
              )
            })}
          </blockquote>
        </div>
      </section>

      {/* Screen 4 — Additive & FoPNL Index (Zero Cards — Ruled Architectural Rows) */}
      <section className="oils-dossier-band" aria-label="Ingredients and additives dossier">
        <div className="oils-wrap">
          <div className="oils-dossier-head">
            <div>
              <p className="oils-kicker">WHAT WE KEEP & WHAT WE BAN</p>
              <h2>Additives & labelling rules, explained plainly.</h2>
            </div>

            <div className="oils-dossier-controls">
              <div className="oils-filter-strip" role="group" aria-label="Filter decoder entries">
                {CATEGORIES.map((c) => (
                  <button
                    key={c}
                    type="button"
                    className={category === c ? 'active' : ''}
                    onClick={() => setCategory(c)}
                  >
                    {c}
                  </button>
                ))}
              </div>
              <div className="oils-search-line">
                <Icon name="search" size={14} />
                <input
                  type="text"
                  inputMode="search"
                  placeholder="Search TBHQ, INS 627, FoPNL..."
                  aria-label="Search ingredients and INS codes"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
                {query && (
                  <button type="button" onClick={() => setQuery('')} aria-label="Clear search">
                    <Icon name="close" size={13} />
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="oils-ruled-list">
            {visibleEntries.length === 0 ? (
              <div className="oils-empty-dossier">
                <p>No ingredients match “{query}”.</p>
                <button
                  type="button"
                  className="oils-btn-primary"
                  onClick={() => {
                    setCategory('All')
                    setQuery('')
                  }}
                >
                  Show all entries
                </button>
              </div>
            ) : (
              visibleEntries.map((item, idx) => {
                const isOpen = expandedId === item.id
                const tone =
                  item.verdict === 'MORO Standard'
                    ? 'approved'
                    : item.verdict === 'Avoided in MORO'
                      ? 'rejected'
                      : 'caution'
                return (
                  <article
                    key={item.id}
                    className={`oils-dossier-row ${isOpen ? 'is-open' : ''}`}
                  >
                    <button
                      type="button"
                      className="oils-row-trigger"
                      aria-expanded={isOpen}
                      onClick={() => setExpandedId(isOpen ? '' : item.id)}
                    >
                      <span className="oils-row-idx tabular">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <div className="oils-row-main">
                        <strong>{item.term}</strong>
                        <span>{item.summary}</span>
                      </div>
                      <span className="oils-row-cat">
                        {item.category}
                        {item.code ? ` · ${item.code}` : ''}
                      </span>
                      <span className={`oils-verdict-badge tone-${tone}`}>{item.verdict}</span>
                      <span
                        className={`oils-row-plus ${isOpen ? 'rotated' : ''}`}
                        aria-hidden="true"
                      >
                        +
                      </span>
                    </button>
                    {isOpen && (
                      <div className="oils-row-body">
                        <p>{item.detail}</p>
                      </div>
                    )}
                  </article>
                )
              })
            )}
          </div>
        </div>
      </section>

      {/* Screen 5 — Clean Botanical Finale */}
      <section className="oils-finale-band" aria-label="Verify batch reports">
        <div className="oils-wrap oils-finale-inner">
          <div>
            <p className="oils-kicker light">OPEN LAB TRACEABILITY</p>
            <h2>Check the GC-FID lab report for any pouch.</h2>
            <p>
              Enter the code stamped on your pouch to view palm-oil percentage, peroxide value, and
              when the oil was pressed.
            </p>
          </div>
          <div className="oils-finale-actions">
            <button type="button" className="oils-btn-primary" onClick={() => go('trace')}>
              Open batch lab passport <Icon name="arrow" size={16} />
            </button>
            <button type="button" className="oils-btn-outline-light" onClick={() => go('box')}>
              Build your box
            </button>
          </div>
        </div>
      </section>
    </main>
  )
}
