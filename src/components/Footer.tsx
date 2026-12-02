import { useState, type FormEvent } from 'react'
import { BRAND_CONFIG } from '../config/brand.config'
import type { Page } from '../types'
import { Icon } from './Icons'

export function Footer({
  go,
  pauseMotion,
  onToggleMotion,
  onNotify,
}: {
  go: (p: Page) => void
  pauseMotion: boolean
  onToggleMotion: () => void
  onNotify: (message: string) => void
}) {
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [subscribed, setSubscribed] = useState(false)

  const handleSubscribe = (e: FormEvent) => {
    e.preventDefault()
    const trimmed = email.trim()
    if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setError('Enter a valid email address.')
      return
    }
    setError('')
    setSubscribed(true)
    setEmail('')
    onNotify(`Subscribed to ${BRAND_CONFIG.brandName} batch notes`)
  }

  return (
    <footer className="footer ebc-footer">
      <div className="footer-wave-top" aria-hidden="true">
        <svg viewBox="0 0 1440 44" preserveAspectRatio="none">
          <path
            d="M0,22 C120,44 240,0 360,22 C480,44 600,0 720,22 C840,44 960,0 1080,22 C1200,44 1320,0 1440,22 L1440,44 L0,44 Z"
            fill="#C8450B"
          />
        </svg>
      </div>

      <div className="footer-main">
        <div>
          <button
            type="button"
            className="wordmark light"
            onClick={() => go('home')}
            aria-label={`${BRAND_CONFIG.brandName} Home`}
          >
            {BRAND_CONFIG.shortMark}
            <i aria-hidden="true">●</i>
          </button>
          <p>{BRAND_CONFIG.tagline}</p>
          <small className="footer-fssai tabular">
            {BRAND_CONFIG.brandName} · FSSAI Relabeller {BRAND_CONFIG.fssaiRelabellerNo} · Co-Packer{' '}
            {BRAND_CONFIG.fssaiCopackerNo} · GSTIN {BRAND_CONFIG.gstin}
          </small>
        </div>

        <div>
          <b>Shop</b>
          <button type="button" onClick={() => go('box')}>
            Build Your Box (save up to 12%)
          </button>
          <button type="button" onClick={() => go('shop')}>
            All 6 snacks
          </button>
          <button type="button" onClick={() => go('checkout')}>
            Checkout
          </button>
          <button type="button" onClick={() => go('account')}>
            My account & credits
          </button>
        </div>

        <div>
          <b>Explore & Lab</b>
          <button type="button" onClick={() => go('decode')}>
            Our Oils & INS Decoder
          </button>
          <button type="button" onClick={() => go('trace')}>
            Verify Batch QR
          </button>
          <button type="button" onClick={() => go('recipes')}>
            2-Min Recipes
          </button>
        </div>

        <div>
          <b>Join the {BRAND_CONFIG.shortMark} Crunch Club.</b>
          <p>Monthly mill pressings, new millet drops, and NABL test logs.</p>
          {subscribed ? (
            <div className="newsletter-done" role="status">
              <Icon name="check" size={14} /> You’re on the list for fresh batch drops.
            </div>
          ) : (
            <form className="newsletter-form" onSubmit={handleSubscribe} noValidate>
              <div className="newsletter ebc-newsletter">
                <input
                  type="email"
                  placeholder="E-mail address"
                  aria-label="Email address for newsletter"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value)
                    if (error) setError('')
                  }}
                />
                <button type="submit" aria-label="Subscribe to newsletter">
                  <Icon name="arrow" size={16} />
                </button>
              </div>
              {error && <span className="newsletter-error">{error}</span>}
            </form>
          )}
        </div>
      </div>

      <div className="footer-bottom">
        <span>
          © 2026 {BRAND_CONFIG.brandName} · {BRAND_CONFIG.domain}
        </span>
        <span className="footer-pay-pills">UPI Intent · RuPay · Visa · Verified COD</span>
        <button type="button" onClick={onToggleMotion} aria-pressed={pauseMotion}>
          {pauseMotion ? 'Resume Motion' : 'Pause Motion'}
        </button>
        <button type="button" onClick={() => go('staff')}>
          Ops & FEFO Console
        </button>
      </div>
    </footer>
  )
}
