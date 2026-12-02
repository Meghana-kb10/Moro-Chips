import { useState, type FormEvent } from 'react'
import {
  createSubscriptionApi,
  mapServerSubscriptionToUi,
  submitComplaintApi,
  updateSubscriptionApi,
} from '../api/account'
import {
  createAddressApi,
  deleteAddressApi,
  logoutApi,
  mapServerAddressToUi,
  sendOtpApi,
  updateAddressApi,
  updateMeApi,
  verifyOtpApi,
  type ServerUserProfile,
} from '../api/auth'
import { ApiError } from '../api/client'
import { BoxThumb } from '../components/BoxThumb'
import { Icon } from '../components/Icons'
import { INITIAL_PRODUCTS, lookupPincode, money, summarizeBoxCounts } from '../data/moroData'
import { HERO_IMAGE } from '../data/productImages'
import type {
  AccountTab,
  AddressRecord,
  BreakageClaim,
  CustomerProfile,
  LoyaltyEntry,
  OrderRecord,
  OrderStatus,
  Page,
  Product,
  SubscriptionRecord,
} from '../types'

const ORDER_STEPS: { status: OrderStatus; label: string }[] = [
  { status: 'Paid', label: 'Confirmed' },
  { status: 'Preparing', label: 'FEFO Picked' },
  { status: 'Dispatched', label: 'Dispatched' },
  { status: 'Delivered', label: 'Delivered' },
]

export function AccountPage({
  profile,
  setProfile,
  orders,
  products,
  subscriptions,
  setSubscriptions,
  loyaltyLedger,
  claims,
  onAddClaim,
  addresses,
  setAddresses,
  go,
  onReorder,
  onTraceBatch,
  onViewOrder,
  onAuthenticated,
  onSignedOut,
  onNotify,
}: {
  profile: CustomerProfile
  setProfile: (next: CustomerProfile) => void
  orders: OrderRecord[]
  products: Product[]
  subscriptions: SubscriptionRecord[]
  setSubscriptions: (next: SubscriptionRecord[]) => void
  loyaltyLedger: LoyaltyEntry[]
  claims: BreakageClaim[]
  onAddClaim: (claim: BreakageClaim) => void
  onSubmitClaim?: (orderId: string, batchCode: string, note: string, refundAmount: number) => void
  addresses: AddressRecord[]
  setAddresses: (next: AddressRecord[]) => void
  go: (page: Page) => void
  onReorder: (order: OrderRecord) => void
  onTraceBatch: (code: string) => void
  onViewOrder: (orderId: string) => void
  onAuthenticated?: (user: ServerUserProfile) => Promise<void> | void
  onSignedOut?: () => void
  onNotify: (msg: string) => void
}) {
  const [tab, setTab] = useState<AccountTab>('Orders')
  const [otpPhone, setOtpPhone] = useState(profile.phone || '+919900000010')
  const [otpSent, setOtpSent] = useState(false)
  const [otpCode, setOtpCode] = useState('')
  const [devOtp, setDevOtp] = useState<string | null>(null)
  const [otpError, setOtpError] = useState('')
  const [otpBusy, setOtpBusy] = useState(false)

  const [claimingOrderId, setClaimingOrderId] = useState<string | null>(null)
  const [claimBatch, setClaimBatch] = useState('MRO-2611-MAS01')
  const [claimIssueType, setClaimIssueType] = useState<
    'CRUSHED_PRODUCT' | 'STALE_PRODUCT' | 'DAMAGED_PACKAGE' | 'MISSING_PRODUCT'
  >('CRUSHED_PRODUCT')
  const [claimNote, setClaimNote] = useState('1 chip pouch arrived crushed in transit')
  const [claimEvidenceUrl, setClaimEvidenceUrl] = useState(
    'https://cdn.moro.in/claims/crushed-pack-evidence.jpg',
  )
  const [claimBusy, setClaimBusy] = useState(false)

  const [subBusyId, setSubBusyId] = useState<string | null>(null)
  const [creatingSub, setCreatingSub] = useState(false)

  const [addingAddress, setAddingAddress] = useState(false)
  const [addrLabel, setAddrLabel] = useState('HOME')
  const [addrPincode, setAddrPincode] = useState('')
  const [addrStreet, setAddrStreet] = useState('')
  const [addrCity, setAddrCity] = useState('')
  const [addrState, setAddrState] = useState('')
  const [addrStateCode, setAddrStateCode] = useState('KA')
  const [addrPhone, setAddrPhone] = useState(profile.phone)
  const [addrBusy, setAddrBusy] = useState(false)

  const [firstName, setFirstName] = useState(profile.firstName)
  const [lastName, setLastName] = useState(profile.lastName)
  const [email, setEmail] = useState(profile.email)
  const [phone, setPhone] = useState(profile.phone)
  const [favCategory, setFavCategory] = useState(profile.favouriteCategory)
  const [profileBusy, setProfileBusy] = useState(false)

  const loyaltyBalance = loyaltyLedger.reduce(
    (sum, item) => (item.type === 'credit' ? sum + item.amount : sum - item.amount),
    0,
  )

  const handleSendOtp = async (e: FormEvent) => {
    e.preventDefault()
    setOtpError('')
    setOtpBusy(true)
    try {
      const res = await sendOtpApi(otpPhone.trim())
      setOtpSent(true)
      setDevOtp(res.devOtp ?? null)
      onNotify(`WhatsApp OTP sent to ${res.phone}`)
    } catch (err) {
      setOtpError(err instanceof ApiError ? err.message : 'Unable to send OTP')
    } finally {
      setOtpBusy(false)
    }
  }

  const handleVerifyOtp = async (e: FormEvent) => {
    e.preventDefault()
    setOtpError('')
    setOtpBusy(true)
    try {
      const res = await verifyOtpApi(otpPhone.trim(), otpCode.trim())
      setOtpSent(false)
      setOtpCode('')
      setDevOtp(null)
      if (onAuthenticated) await onAuthenticated(res.user)
      onNotify(`Signed in as ${res.user.name || res.user.phone}`)
    } catch (err) {
      setOtpError(err instanceof ApiError ? err.message : 'Invalid or expired OTP')
    } finally {
      setOtpBusy(false)
    }
  }

  if (!profile.signedIn) {
    return (
      <main className="page account-signed-out">
        <div className="empty-panel">
          <div className="cart-empty-icon">
            <Icon name="user" size={24} />
          </div>
          <p className="eyebrow">PASSWORDLESS WHATSAPP OTP</p>
          <h1>Sign in with your mobile.</h1>
          <p>
            10-second login via WhatsApp OTP to access your orders, 5% GST tax invoices,
            Autopay boxes, and Crunch Credits.
          </p>

          {!otpSent ? (
            <form className="otp-form" onSubmit={(e) => void handleSendOtp(e)}>
              <input
                type="tel"
                value={otpPhone}
                onChange={(e) => setOtpPhone(e.target.value)}
                placeholder="+91 9900000010"
                aria-label="Mobile number"
              />
              <button type="submit" className="primary" disabled={otpBusy}>
                {otpBusy ? 'Sending…' : 'Send WhatsApp OTP'} <Icon name="arrow" size={16} />
              </button>
            </form>
          ) : (
            <form className="otp-form" onSubmit={(e) => void handleVerifyOtp(e)}>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="Enter 6-digit OTP"
                aria-label="OTP code"
              />
              <button type="submit" className="primary" disabled={otpBusy || otpCode.length < 6}>
                {otpBusy ? 'Verifying…' : 'Verify & Sign In'} <Icon name="check" size={16} />
              </button>
            </form>
          )}
          {devOtp && (
            <p className="dev-otp-hint" role="status">
              Dev OTP: <b className="tabular">{devOtp}</b>
            </p>
          )}
          {otpError && (
            <p className="checkout-submit-err" role="alert">
              {otpError}
            </p>
          )}
        </div>
      </main>
    )
  }

  const handleAddAddress = async (e: FormEvent) => {
    e.preventDefault()
    if (!addrStreet.trim() || !addrCity.trim() || !addrState.trim()) return
    const cleanPin = addrPincode.replace(/\D/g, '').slice(0, 6) || '560064'
    const pinInfo = lookupPincode(cleanPin)
    const labelUp = addrLabel.trim().toUpperCase()
    const addressType = labelUp === 'OFFICE' ? 'OFFICE' : labelUp === 'OTHER' ? 'OTHER' : 'HOME'
    setAddrBusy(true)
    try {
      const created = await createAddressApi({
        recipientName: `${profile.firstName} ${profile.lastName}`.trim(),
        phone: (addrPhone || profile.phone).trim(),
        addressLine: addrStreet.trim(),
        city: addrCity.trim(),
        state: addrState.trim(),
        stateCode: addrStateCode || pinInfo.stateCode,
        pincode: cleanPin,
        addressType,
        isDefault: addresses.length === 0,
      })
      setAddresses([...addresses, mapServerAddressToUi(created)])
      setAddrLabel('HOME')
      setAddrPincode('')
      setAddrStreet('')
      setAddrCity('')
      setAddrState('')
      setAddingAddress(false)
      onNotify('Saved new delivery address to your account')
    } catch (err) {
      onNotify(err instanceof ApiError ? err.message : 'Unable to save address')
    } finally {
      setAddrBusy(false)
    }
  }

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault()
    setProfileBusy(true)
    try {
      const fullName = `${firstName.trim()} ${lastName.trim()}`.trim()
      const updated = await updateMeApi({
        name: fullName || undefined,
        email: email.trim() || undefined,
      })
      const parts = (updated.name || fullName || profile.firstName).split(/\s+/)
      setProfile({
        ...profile,
        firstName: parts[0] || firstName.trim(),
        lastName: parts.slice(1).join(' ') || lastName.trim(),
        email: updated.email || email.trim(),
        phone: updated.phone || phone.trim(),
        favouriteCategory: favCategory,
      })
      onNotify('Profile saved to database')
    } catch (err) {
      onNotify(err instanceof ApiError ? err.message : 'Unable to save profile')
    } finally {
      setProfileBusy(false)
    }
  }

  const handleCreateSubscription = async () => {
    setCreatingSub(true)
    try {
      const created = await createSubscriptionApi({
        planName: 'Monthly Cold-Pressed Crunch Plan',
        boxTierCode: 'BOX_10',
        frequency: 'MONTHLY',
        items: [
          { skuOrId: 'CHP-MAS-60', quantity: 3 },
          { skuOrId: 'CHP-CUR-60', quantity: 2 },
          { skuOrId: 'NAM-BHU-150', quantity: 3 },
          { skuOrId: 'NAM-PUD-150', quantity: 2 },
        ],
      })
      const mapped = mapServerSubscriptionToUi(created, products)
      if (mapped) {
        setSubscriptions([mapped, ...subscriptions])
      }
      onNotify('10-Pack Monthly Autopay Plan created')
    } catch (err) {
      onNotify(err instanceof ApiError ? err.message : 'Unable to create subscription')
    } finally {
      setCreatingSub(false)
    }
  }

  const displayedOrders = orders

  return (
    <main className="page account-page">
      <div className="account-heading">
        <div>
          <p className="eyebrow">
            MY MORO · {money(loyaltyBalance)} CRUNCH CREDITS
            {profile.referralCode ? ` · REFERRAL ${profile.referralCode}` : ''}
          </p>
          <h1>Welcome back, {profile.firstName}.</h1>
        </div>
        <button
          type="button"
          className="text-button"
          onClick={() => {
            void logoutApi().catch(() => {})
            onSignedOut?.()
            setProfile({ ...profile, signedIn: false })
            onNotify('Signed out')
          }}
        >
          <Icon name="logout" size={14} /> Sign out
        </button>
      </div>

      <div className="account-layout">
        <aside className="account-nav" role="tablist" aria-label="Account sections">
          {(
            ['Orders', 'Subscriptions', 'Crunch Credits', 'Addresses', 'Profile'] as AccountTab[]
          ).map((item) => (
            <button
              key={item}
              type="button"
              role="tab"
              aria-selected={tab === item}
              className={tab === item ? 'active' : ''}
              onClick={() => setTab(item)}
            >
              {item}
            </button>
          ))}
        </aside>

        {tab === 'Orders' && (
          <section className="orders" aria-label="Your orders">
            <div className="orders-title">
              <h2>Your orders ({displayedOrders.length})</h2>
              <button type="button" className="primary small" onClick={() => go('box')}>
                Build a box
              </button>
            </div>

            {displayedOrders.length === 0 ? (
              <div className="empty-panel">
                <h3>No orders placed on this mobile yet.</h3>
                <p>Build a custom 8-pack box and your order history + GST invoices will appear here.</p>
              </div>
            ) : (
              displayedOrders.map((order) => {
                const currentStepIndex = ORDER_STEPS.findIndex((s) => s.status === order.status)
                const matchingClaim = claims.find(
                  (c) => c.orderId === order.serverId || c.orderId === order.id,
                )
                return (
                  <article className="order-card" key={order.id}>
                    <div className="order-card-head">
                      <div>
                        <span className="tabular">
                          ORDER {order.id} · {order.paymentMode} · {order.cartonCode}
                        </span>
                        <b>Placed {order.placedOn}</b>
                      </div>
                      <span className={`status status-${order.status.toLowerCase()}`}>
                        <i aria-hidden="true" />{' '}
                        {order.backendStatus === 'CANCELLED' ? 'Cancelled' : order.status}
                      </span>
                    </div>

                    <div className="order-card-body">
                      <div className="order-thumb">
                        {order.itemsSummary.toLowerCase().includes('pack') ? (
                          <BoxThumb counts={{ 1: 1, 3: 1, 4: 1, 5: 1 }} products={INITIAL_PRODUCTS} />
                        ) : (
                          <img src={HERO_IMAGE} alt="" />
                        )}
                      </div>
                      <div>
                        <h3>{order.itemsSummary}</h3>
                        <p>{order.itemDetails}</p>
                        <small className="order-address-line">
                          <Icon name="mapPin" size={12} /> {order.address}
                        </small>
                      </div>
                      <strong className="tabular">{money(order.total)}</strong>
                    </div>

                    <div className="order-progress" aria-label="Delivery progress">
                      {ORDER_STEPS.map((step, idx) => {
                        const cls =
                          idx < currentStepIndex
                            ? 'done'
                            : idx === currentStepIndex
                              ? 'active'
                              : ''
                        return (
                          <div key={step.status} className={cls}>
                            <i aria-hidden="true" />
                            <span>{step.label}</span>
                          </div>
                        )
                      })}
                    </div>

                    <div className="order-card-foot">
                      <div className="order-foot-links">
                        <button
                          type="button"
                          className="link-inline"
                          onClick={() => onViewOrder(order.id)}
                        >
                          Track & GST Invoice →
                        </button>
                        <button
                          type="button"
                          className="link-inline"
                          onClick={() =>
                            onTraceBatch(order.allocatedBatches?.[0] || 'MRO-2611-MAS01')
                          }
                        >
                          Verify batch lab
                        </button>
                        {matchingClaim ? (
                          <span className="pill-sage">
                            Claim {matchingClaim.status}
                          </span>
                        ) : (
                          order.serverId && (
                            <button
                              type="button"
                              className="link-inline muted"
                              onClick={() =>
                                setClaimingOrderId(claimingOrderId === order.id ? null : order.id)
                              }
                            >
                              Report crushed / stale pack
                            </button>
                          )
                        )}
                      </div>
                      <button
                        type="button"
                        className="outline compact"
                        onClick={() => onReorder(order)}
                      >
                        1-tap reorder
                      </button>
                    </div>

                    {claimingOrderId === order.id && order.serverId && (
                      <form
                        className="claim-inline-form"
                        onSubmit={async (e) => {
                          e.preventDefault()
                          setClaimBusy(true)
                          try {
                            const created = await submitComplaintApi({
                              orderId: order.serverId!,
                              issueType: claimIssueType,
                              description: `${claimNote} (Batch ${claimBatch})`,
                              imageUrls: claimEvidenceUrl.trim() ? [claimEvidenceUrl.trim()] : [],
                            })
                            onAddClaim({
                              id: created.id,
                              orderId: order.serverId!,
                              batchCode: claimBatch,
                              note: created.description,
                              refundAmount: Math.round((created.refund_paise ?? 0) / 100),
                              status: created.status,
                              createdAt: new Date(created.created_at).toLocaleDateString('en-IN'),
                            })
                            setClaimingOrderId(null)
                            onNotify(`Complaint ${created.id} submitted for food-safety QA review`)
                          } catch (err) {
                            onNotify(
                              err instanceof ApiError ? err.message : 'Unable to submit claim',
                            )
                          } finally {
                            setClaimBusy(false)
                          }
                        }}
                      >
                        <p className="eyebrow">FOOD-SAFETY RETURN & CRUNCH CREDIT CLAIM</p>
                        <div className="field-grid">
                          <label>
                            Issue Type
                            <select
                              value={claimIssueType}
                              onChange={(e) =>
                                setClaimIssueType(
                                  e.target.value as
                                    | 'CRUSHED_PRODUCT'
                                    | 'STALE_PRODUCT'
                                    | 'DAMAGED_PACKAGE'
                                    | 'MISSING_PRODUCT',
                                )
                              }
                            >
                              <option value="CRUSHED_PRODUCT">Crushed Product</option>
                              <option value="STALE_PRODUCT">Stale / Seal Issue</option>
                              <option value="DAMAGED_PACKAGE">Damaged 5-Ply Box</option>
                              <option value="MISSING_PRODUCT">Missing Pouch</option>
                            </select>
                          </label>
                          <label>
                            Batch code on pouch
                            <input
                              value={claimBatch}
                              onChange={(e) => setClaimBatch(e.target.value)}
                              required
                            />
                          </label>
                          <label className="full">
                            Issue note
                            <input
                              value={claimNote}
                              onChange={(e) => setClaimNote(e.target.value)}
                              required
                            />
                          </label>
                          <label className="full">
                            Photo evidence URL (.jpg/.png/.webp)
                            <input
                              value={claimEvidenceUrl}
                              onChange={(e) => setClaimEvidenceUrl(e.target.value)}
                            />
                          </label>
                        </div>
                        <div className="claim-actions">
                          <button type="submit" className="primary small" disabled={claimBusy}>
                            {claimBusy ? 'Submitting…' : 'Submit Issue for QA Review'}
                          </button>
                          <button
                            type="button"
                            className="outline compact"
                            onClick={() => setClaimingOrderId(null)}
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    )}
                  </article>
                )
              })
            )}
          </section>
        )}

        {tab === 'Subscriptions' && (
          <section className="orders" aria-label="UPI Autopay subscriptions">
            <div className="orders-title">
              <h2>UPI Autopay subscriptions</h2>
              <div className="claim-actions">
                <button
                  type="button"
                  className="primary small"
                  disabled={creatingSub}
                  onClick={() => void handleCreateSubscription()}
                >
                  {creatingSub ? 'Creating…' : 'Create 10-Pack Box Plan'}
                </button>
                <button type="button" className="outline compact" onClick={() => go('box')}>
                  Custom builder
                </button>
              </div>
            </div>

            {subscriptions.length === 0 ? (
              <div className="empty-panel">
                <h3>No active subscription boxes yet.</h3>
                <p>Start a 10-Pack Monthly Crunch Plan with 12% savings and flexible skip/pause.</p>
              </div>
            ) : (
              subscriptions.map((sub) => (
                <article className="order-card" key={sub.id}>
                  <div className="order-card-head">
                    <div>
                      <span className="tabular">MANDATE {sub.id} · RBI UPI AUTOPAY (−12%)</span>
                      <b>Next debit: {sub.nextChargeDate}</b>
                    </div>
                    <span
                      className={`status ${
                        sub.status === 'Active' ? 'status-delivered' : 'status-preparing'
                      }`}
                    >
                      <i aria-hidden="true" /> {sub.status}
                    </span>
                  </div>

                  <div className="order-card-body">
                    <div className="order-thumb">
                      <BoxThumb counts={sub.counts} products={products} badgeText="10×" />
                    </div>
                    <div>
                      <h3>10-Pack Monthly Crunch Box</h3>
                      <p>{summarizeBoxCounts(sub.counts, products)}</p>
                      <small className="order-address-line">
                        <Icon name="shield" size={12} /> {sub.preDebitNoticeAt}
                      </small>
                    </div>
                    <strong className="tabular">{money(sub.totalPrice)}</strong>
                  </div>

                  <div className="order-card-foot">
                    <div className="cadence-inline">
                      <span>Cadence:</span>
                      {([15, 30] as const).map((days) => (
                        <button
                          key={days}
                          type="button"
                          disabled={subBusyId === sub.id}
                          className={sub.cadenceDays === days ? 'selected' : ''}
                          onClick={async () => {
                            setSubBusyId(sub.id)
                            try {
                              const updated = await updateSubscriptionApi(sub.id, {
                                frequency: days === 15 ? 'BI_WEEKLY' : 'MONTHLY',
                              })
                              const mapped = mapServerSubscriptionToUi(updated, products)
                              if (mapped) {
                                setSubscriptions(
                                  subscriptions.map((s) => (s.id === sub.id ? mapped : s)),
                                )
                              }
                              onNotify(`Autopay cadence updated to every ${days} days`)
                            } catch (err) {
                              onNotify(
                                err instanceof ApiError ? err.message : 'Unable to update cadence',
                              )
                            } finally {
                              setSubBusyId(null)
                            }
                          }}
                        >
                          {days} days
                        </button>
                      ))}
                    </div>
                    <div className="order-foot-links">
                      <button
                        type="button"
                        className="outline compact"
                        disabled={subBusyId === sub.id}
                        onClick={async () => {
                          setSubBusyId(sub.id)
                          try {
                            const updated = await updateSubscriptionApi(sub.id, { action: 'SKIP' })
                            const mapped = mapServerSubscriptionToUi(updated, products)
                            if (mapped) {
                              setSubscriptions(
                                subscriptions.map((s) => (s.id === sub.id ? mapped : s)),
                              )
                            }
                            onNotify('Skipped next Autopay delivery')
                          } catch (err) {
                            onNotify(err instanceof ApiError ? err.message : 'Unable to skip box')
                          } finally {
                            setSubBusyId(null)
                          }
                        }}
                      >
                        Skip next box
                      </button>
                      <button
                        type="button"
                        className="outline compact"
                        disabled={subBusyId === sub.id}
                        onClick={async () => {
                          setSubBusyId(sub.id)
                          const action = sub.status === 'Active' ? 'PAUSE' : 'RESUME'
                          try {
                            const updated = await updateSubscriptionApi(sub.id, { action })
                            const mapped = mapServerSubscriptionToUi(updated, products)
                            if (mapped) {
                              setSubscriptions(
                                subscriptions.map((s) => (s.id === sub.id ? mapped : s)),
                              )
                            }
                            onNotify(`Subscription ${action === 'PAUSE' ? 'paused' : 'resumed'}`)
                          } catch (err) {
                            onNotify(
                              err instanceof ApiError
                                ? err.message
                                : 'Unable to update subscription',
                            )
                          } finally {
                            setSubBusyId(null)
                          }
                        }}
                      >
                        {sub.status === 'Active' ? 'Pause' : 'Resume'}
                      </button>
                    </div>
                  </div>
                </article>
              ))
            )}
          </section>
        )}

        {tab === 'Crunch Credits' && (
          <section className="orders" aria-label="Crunch Credits loyalty wallet">
            <div className="orders-title">
              <h2>Crunch Credits Wallet</h2>
              <strong className="tabular credits-big">{money(loyaltyBalance)}</strong>
            </div>
            <p className="credits-sub">
              Earn 5% store credit automatically on delivered orders, plus instant refunds on
              verified transit-crushed packs.
              {profile.referralCode && (
                <>
                  {' '}
                  Share your referral code <b className="tabular">{profile.referralCode}</b>!
                </>
              )}
            </p>
            <div className="staff-table-wrap">
              <div className="staff-table">
                <div className="tr labels">
                  <span>Date</span>
                  <span>Activity</span>
                  <span>Type</span>
                  <span>Amount</span>
                </div>
                {loyaltyLedger.map((entry) => (
                  <div className="tr ledger-row" key={entry.id}>
                    <span className="tabular">{entry.date}</span>
                    <span>{entry.reason}</span>
                    <span className="order-status status-delivered">{entry.type}</span>
                    <span className="tabular">
                      {entry.type === 'credit' ? '+' : '−'}
                      {money(entry.amount)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {tab === 'Addresses' && (
          <section className="orders" aria-label="Saved addresses">
            <div className="orders-title">
              <h2>Saved addresses</h2>
              <button
                type="button"
                className="primary small"
                onClick={() => setAddingAddress((prev) => !prev)}
              >
                <Icon name={addingAddress ? 'close' : 'plus'} size={15} />
                {addingAddress ? 'Cancel' : 'Add address'}
              </button>
            </div>

            {addingAddress && (
              <form className="account-form-card" onSubmit={(e) => void handleAddAddress(e)}>
                <div className="field-grid">
                  <label>
                    Type (HOME / OFFICE / OTHER)
                    <input
                      placeholder="HOME"
                      value={addrLabel}
                      onChange={(e) => setAddrLabel(e.target.value)}
                      required
                    />
                  </label>
                  <label>
                    6-digit Pincode
                    <input
                      inputMode="numeric"
                      maxLength={6}
                      placeholder="560064"
                      value={addrPincode}
                      onChange={(e) => {
                        const v = e.target.value
                        setAddrPincode(v)
                        const digits = v.replace(/\D/g, '')
                        if (digits.length === 6) {
                          const info = lookupPincode(digits)
                          setAddrCity(info.city)
                          setAddrState(info.state)
                          setAddrStateCode(info.stateCode)
                        }
                      }}
                      required
                    />
                  </label>
                  <label className="full">
                    Flat / House No. & Street
                    <input
                      placeholder="Flat & street"
                      value={addrStreet}
                      onChange={(e) => setAddrStreet(e.target.value)}
                      required
                    />
                  </label>
                  <label>
                    City
                    <input
                      value={addrCity}
                      onChange={(e) => setAddrCity(e.target.value)}
                      required
                    />
                  </label>
                  <label>
                    State
                    <input
                      value={addrState}
                      onChange={(e) => setAddrState(e.target.value)}
                      required
                    />
                  </label>
                  <label className="full">
                    Recipient Mobile
                    <input
                      value={addrPhone}
                      onChange={(e) => setAddrPhone(e.target.value)}
                      required
                    />
                  </label>
                </div>
                <button type="submit" className="primary small mt-4" disabled={addrBusy}>
                  {addrBusy ? 'Saving…' : 'Save address'}
                </button>
              </form>
            )}

            <div className="address-grid">
              {addresses.map((addr) => (
                <article className="address-card" key={addr.id}>
                  <div className="address-card-head">
                    <b>{addr.label}</b>
                    {addr.isDefault && <span className="pill-sage">Default</span>}
                  </div>
                  <p>{addr.recipient}</p>
                  <p>{addr.street}</p>
                  <p>
                    {addr.city}, {addr.state} {addr.pincode}
                  </p>
                  <small className="tabular">{addr.phone}</small>

                  <div className="address-card-actions">
                    {!addr.isDefault && (
                      <button
                        type="button"
                        className="link-inline"
                        onClick={async () => {
                          try {
                            await updateAddressApi(addr.id, { isDefault: true })
                            setAddresses(
                              addresses.map((a) => ({ ...a, isDefault: a.id === addr.id })),
                            )
                            onNotify(`${addr.label} set as default address`)
                          } catch (err) {
                            onNotify(err instanceof ApiError ? err.message : 'Update failed')
                          }
                        }}
                      >
                        Set default
                      </button>
                    )}
                    {addresses.length > 1 && (
                      <button
                        type="button"
                        className="cart-remove-btn"
                        onClick={async () => {
                          try {
                            await deleteAddressApi(addr.id)
                            const filtered = addresses.filter((a) => a.id !== addr.id)
                            if (addr.isDefault && filtered[0]) filtered[0].isDefault = true
                            setAddresses(filtered)
                            onNotify('Address removed')
                          } catch (err) {
                            onNotify(err instanceof ApiError ? err.message : 'Delete failed')
                          }
                        }}
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {tab === 'Profile' && (
          <section className="orders" aria-label="Profile settings">
            <div className="orders-title">
              <h2>Profile & preferences</h2>
            </div>

            <form className="account-form-card" onSubmit={(e) => void handleSaveProfile(e)}>
              <div className="field-grid">
                <label>
                  First name
                  <input
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    required
                  />
                </label>
                <label>
                  Last name
                  <input
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    required
                  />
                </label>
                <label className="full">
                  Email address
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </label>
                <label>
                  Mobile number
                  <input type="tel" value={phone} disabled />
                </label>
                <label>
                  Dietary / snack preference
                  <input value={favCategory} onChange={(e) => setFavCategory(e.target.value)} />
                </label>
              </div>
              <button type="submit" className="primary small mt-4" disabled={profileBusy}>
                {profileBusy ? 'Saving…' : 'Save profile'}
              </button>
            </form>
          </section>
        )}
      </div>
    </main>
  )
}
