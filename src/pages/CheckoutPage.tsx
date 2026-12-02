import { useEffect, useRef, useState, type FormEvent } from 'react'
import {
  createAddressApi,
  logoutApi,
  sendOtpApi,
  verifyOtpApi,
  type ServerUserProfile,
} from '../api/auth'
import { cartItemsToServerLines, validateCartOnServer, type CartValidationResponse } from '../api/boxes'
import { validateCouponApi } from '../api/cart'
import { ApiError } from '../api/client'
import {
  confirmCodOrderApi,
  createPaymentSessionApi,
  evaluateCodApi,
  getOrderDetailApi,
  mapServerOrderToUiRecord,
  placeOrderApi,
  simulatePaymentSandboxApi,
  type ServerCodEvalResponse,
  type ServerPaymentSession,
} from '../api/orders'
import { BoxThumb } from '../components/BoxThumb'
import { Icon } from '../components/Icons'
import {
  BOX_TIERS,
  COD_HANDLING_FEE,
  computeBoxPricing,
  computeCartTotals,
  EXPRESS_DELIVERY_FEE,
  FREE_DELIVERY_THRESHOLD,
  money,
  PARTIAL_COD_DEPOSIT,
  PREPAID_DISCOUNT_AMOUNT,
  PROMO_CODES,
  STANDARD_DELIVERY_FEE,
  summarizeBoxCounts,
} from '../data/moroData'
import { PRODUCT_IMAGES } from '../data/productImages'
import { extractFivePercentGst } from '../lib/gst'
import { assessCodRisk } from '../lib/rtoRisk'
import type {
  AddressRecord,
  CartItem,
  CustomerProfile,
  OrderRecord,
  Page,
  Product,
} from '../types'

interface CheckoutErrors {
  otp?: string
  firstName?: string
  lastName?: string
  email?: string
  phone?: string
  pincode?: string
  street?: string
  city?: string
  state?: string
  codConfirm?: string
  submit?: string
}

function toApiPayMethod(
  mode: 'UPI Intent' | 'Card' | 'Verified COD' | 'Partial COD',
): 'UPI' | 'CARD' | 'COD' | 'PARTIAL_COD' {
  if (mode === 'Card') return 'CARD'
  if (mode === 'Verified COD') return 'COD'
  if (mode === 'Partial COD') return 'PARTIAL_COD'
  return 'UPI'
}

export function CheckoutPage({
  items,
  products,
  profile,
  addresses = [],
  defaultAddress,
  loyaltyBalance,
  appliedPromo,
  onSetPromo,
  go,
  onEditBox,
  onAuthenticated,
  onServerOrderCompleted,
  onViewOrder,
}: {
  items: CartItem[]
  products: Product[]
  profile: CustomerProfile
  addresses?: AddressRecord[]
  defaultAddress?: AddressRecord
  loyaltyBalance: number
  appliedPromo: string | null
  onSetPromo: (code: string | null) => void
  go: (page: Page) => void
  onEditBox: (
    itemId: string,
    tierSize: 4 | 6 | 8 | 10,
    counts: Record<number, number>,
    isSubscription?: boolean,
  ) => void
  onAuthenticated?: (user: ServerUserProfile) => Promise<void> | void
  onServerOrderCompleted?: (order: OrderRecord) => void
  onPlaceOrder?: (
    order: Omit<OrderRecord, 'id' | 'placedOn' | 'status'>,
  ) => OrderRecord
  onViewOrder: (orderId: string) => void
}) {
  // Step 1 — Real Passwordless Mobile/WhatsApp OTP via Redis
  const [otpVerified, setOtpVerified] = useState(profile.signedIn)
  const [otpSent, setOtpSent] = useState(false)
  const [otpInput, setOtpInput] = useState('')
  const [devOtp, setDevOtp] = useState<string | null>(null)
  const [otpBusy, setOtpBusy] = useState(false)
  const [smsCountdown, setSmsCountdown] = useState(15)

  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(
    defaultAddress && !defaultAddress.id.startsWith('addr-1') ? defaultAddress.id : null,
  )
  const initialAddressAppliedRef = useRef(false)
  const [saveNewAddress, setSaveNewAddress] = useState(true)

  const [firstName, setFirstName] = useState(profile.firstName)
  const [lastName, setLastName] = useState(profile.lastName)
  const [email, setEmail] = useState(profile.email)
  const [phone, setPhone] = useState(defaultAddress?.phone || profile.phone)
  const [pincode, setPincode] = useState(defaultAddress?.pincode || '560064')
  const [street, setStreet] = useState(
    defaultAddress?.street || '42, 12th Main Rd, Indiranagar',
  )
  const [city, setCity] = useState(defaultAddress?.city || 'Bengaluru')
  const [stateName, setStateName] = useState(defaultAddress?.state || 'Karnataka')
  const [stateCode, setStateCode] = useState(defaultAddress?.stateCode || 'KA')

  const [deliveryType, setDeliveryType] = useState<'standard' | 'express'>('standard')
  const [paymentMode, setPaymentMode] = useState<
    'UPI Intent' | 'Card' | 'Verified COD' | 'Partial COD'
  >('UPI Intent')
  const [codWhatsappConfirmed, setCodWhatsappConfirmed] = useState(true)

  const [promoInput, setPromoInput] = useState('')
  const [promoError, setPromoError] = useState('')
  const [promoLoading, setPromoLoading] = useState(false)
  const [useCredits, setUseCredits] = useState(false)
  const [errors, setErrors] = useState<CheckoutErrors>({})
  const [submitting, setSubmitting] = useState(false)

  const [serverCodEval, setServerCodEval] = useState<ServerCodEvalResponse | null>(null)
  const [serverCartSummary, setServerCartSummary] = useState<CartValidationResponse | null>(null)
  const [sandboxModal, setSandboxModal] = useState<{
    orderId: string
    orderNumber: string
    session: ServerPaymentSession
    rawOrder: Record<string, unknown>
    error?: string
    busy?: boolean
  } | null>(null)
  const [completedOrder, setCompletedOrder] = useState<OrderRecord | null>(null)
  const idempotencyKeyRef = useRef<string>(
    `idem_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
  )

  useEffect(() => {
    setOtpVerified(profile.signedIn)
    if (profile.signedIn) {
      if (profile.firstName) setFirstName(profile.firstName)
      if (profile.lastName) setLastName(profile.lastName)
      if (profile.email) setEmail(profile.email)
      if (profile.phone) setPhone(profile.phone)
    }
  }, [profile.signedIn, profile.firstName, profile.lastName, profile.email, profile.phone])

  useEffect(() => {
    if (initialAddressAppliedRef.current) return
    const dbAddr = addresses.find((a) => !a.id.startsWith('addr-1'))
    if (dbAddr) {
      const preferred = addresses.find((a) => a.isDefault && !a.id.startsWith('addr-1')) || dbAddr
      initialAddressAppliedRef.current = true
      setSelectedAddressId(preferred.id)
      setPhone(preferred.phone)
      setPincode(preferred.pincode)
      setStreet(preferred.street)
      setCity(preferred.city)
      setStateName(preferred.state)
      setStateCode(preferred.stateCode)
    }
  }, [addresses])

  useEffect(() => {
    if (!otpSent || otpVerified || smsCountdown <= 0) return
    const timer = window.setInterval(() => {
      setSmsCountdown((s) => Math.max(0, s - 1))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [otpSent, otpVerified, smsCountdown])

  const localTotals = computeCartTotals(items, products)
  const pouchCount = localTotals.pouchCount
  const volumetric = localTotals.volumetric
  const subtotal = serverCartSummary
    ? Math.round(serverCartSummary.subtotalPaise / 100)
    : localTotals.subtotal
  const freeGiftEligible =
    Boolean(serverCartSummary?.freeGiftTitle) || localTotals.freeGiftEligible

  useEffect(() => {
    if (items.length === 0) {
      setServerCartSummary(null)
      return
    }
    let active = true
    const timer = window.setTimeout(() => {
      validateCartOnServer({
        items: cartItemsToServerLines(items, products),
        couponCode: appliedPromo,
        paymentMethod: toApiPayMethod(paymentMode),
        destinationStateCode: stateCode,
      })
        .then((res) => {
          if (active) setServerCartSummary(res)
        })
        .catch(() => {
          if (active) setServerCartSummary(null)
        })
    }, 150)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [items, products, appliedPromo, paymentMode, stateCode])

  const cleanPin = pincode.replace(/\D/g, '').slice(0, 6)
  const localRto = assessCodRisk({
    pincode: cleanPin.length === 6 ? cleanPin : '560064',
    street,
    orderTotalRs: subtotal,
  })

  useEffect(() => {
    if (!otpVerified || cleanPin.length !== 6 || street.trim().length < 2) {
      setServerCodEval(null)
      return
    }
    let active = true
    const timer = window.setTimeout(() => {
      evaluateCodApi({
        pincode: cleanPin,
        street: street.trim(),
        orderTotalPaise: subtotal * 100,
      })
        .then((res) => {
          if (active) setServerCodEval(res)
        })
        .catch(() => {
          if (active) setServerCodEval(null)
        })
    }, 180)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [otpVerified, cleanPin, street, subtotal])

  const rtoAssessment = serverCodEval
    ? {
        ...localRto,
        score: serverCodEval.score,
        riskTier: serverCodEval.riskTier,
        codAllowed: serverCodEval.codAllowed,
        partialCodRequired: serverCodEval.partialCodRequired,
        etaDays: serverCodEval.etaDays,
        city: serverCodEval.city,
        state: serverCodEval.state,
        stateCode: serverCodEval.stateCode,
        addressQualityScore: serverCodEval.addressQualityScore,
        addressWarnings: serverCodEval.addressWarnings,
      }
    : localRto
  const riskTier = rtoAssessment.riskTier

  useEffect(() => {
    if (cleanPin.length === 6) {
      setCity(rtoAssessment.city)
      setStateName(rtoAssessment.state)
      setStateCode(rtoAssessment.stateCode)
      if (!rtoAssessment.codAllowed && (paymentMode === 'Verified COD' || paymentMode === 'Partial COD')) {
        setPaymentMode('UPI Intent')
      } else if (rtoAssessment.partialCodRequired && paymentMode === 'Verified COD') {
        setPaymentMode('Partial COD')
      } else if (!rtoAssessment.partialCodRequired && paymentMode === 'Partial COD') {
        setPaymentMode('Verified COD')
      }
    }
  }, [
    cleanPin,
    rtoAssessment.city,
    rtoAssessment.state,
    rtoAssessment.stateCode,
    rtoAssessment.codAllowed,
    rtoAssessment.partialCodRequired,
    paymentMode,
  ])

  const promoRule = appliedPromo ? PROMO_CODES[appliedPromo] : undefined
  const promoValidForSubtotal = promoRule ? subtotal >= promoRule.minSubtotal : false
  const discount = serverCartSummary
    ? Math.round(serverCartSummary.discountPaise / 100)
    : promoRule && promoValidForSubtotal
      ? promoRule.type === 'flat'
        ? promoRule.value
        : Math.round(subtotal * promoRule.value)
      : 0

  const autoPrepaidDiscount = serverCartSummary
    ? Math.round(serverCartSummary.prepaidDiscountPaise / 100)
    : paymentMode === 'UPI Intent' &&
        subtotal >= FREE_DELIVERY_THRESHOLD &&
        !discount
      ? PREPAID_DISCOUNT_AMOUNT
      : 0

  const creditsAllowed = !discount && !autoPrepaidDiscount && subtotal >= 500 && loyaltyBalance > 0
  const creditsUsed =
    useCredits && creditsAllowed ? Math.min(loyaltyBalance, Math.round(subtotal * 0.25)) : 0

  const qualifiesFreeStandard = subtotal >= FREE_DELIVERY_THRESHOLD
  const deliveryFee =
    items.length === 0
      ? 0
      : deliveryType === 'express'
        ? EXPRESS_DELIVERY_FEE
        : serverCartSummary
          ? Math.round(serverCartSummary.shippingPaise / 100)
          : qualifiesFreeStandard
            ? 0
            : STANDARD_DELIVERY_FEE

  const codFee = paymentMode === 'Verified COD' || paymentMode === 'Partial COD' ? COD_HANDLING_FEE : 0
  const total = Math.max(
    0,
    subtotal - discount - autoPrepaidDiscount - creditsUsed + deliveryFee + codFee,
  )

  const gst = extractFivePercentGst(total, stateCode)

  const handleSendOtp = async () => {
    setErrors((prev) => ({ ...prev, otp: undefined, phone: undefined }))
    setOtpBusy(true)
    try {
      const res = await sendOtpApi(phone.trim())
      setOtpSent(true)
      setSmsCountdown(res.resendCooldownSeconds || 15)
      setDevOtp(res.devOtp ?? null)
    } catch (err) {
      setErrors((prev) => ({
        ...prev,
        otp: err instanceof ApiError ? err.message : 'Unable to send OTP. Check mobile number.',
      }))
    } finally {
      setOtpBusy(false)
    }
  }

  const handleVerifyOtp = async () => {
    setErrors((prev) => ({ ...prev, otp: undefined }))
    setOtpBusy(true)
    try {
      const res = await verifyOtpApi(phone.trim(), otpInput.trim())
      setOtpVerified(true)
      setDevOtp(null)
      if (onAuthenticated) await onAuthenticated(res.user)
    } catch (err) {
      setErrors((prev) => ({
        ...prev,
        otp: err instanceof ApiError ? err.message : 'Invalid or expired OTP',
      }))
    } finally {
      setOtpBusy(false)
    }
  }

  const handleSwitchNumber = async () => {
    await logoutApi().catch(() => {})
    setOtpVerified(false)
    setOtpSent(false)
    setOtpInput('')
    setDevOtp(null)
    setSelectedAddressId(null)
  }

  if (completedOrder) {
    return (
      <main className="confirmation">
        <div className="confirm-icon">
          <Icon name="check" size={32} />
        </div>
        <p className="eyebrow">ORDER CONFIRMED · FEFO BATCHES ALLOCATED</p>
        <h1>We’re packing your crunch.</h1>
        <p>
          Assigned to crush-proof 5-ply carton{' '}
          <b className="tabular">{completedOrder.cartonCode}</b> ({completedOrder.cartonDims}).
          Shiprocket tracking updates will arrive on WhatsApp.
        </p>

        <div className="order-code">
          <span>Order reference</span>
          <b className="tabular">{completedOrder.id}</b>
        </div>

        <div className="confirm-summary">
          <div>
            <span>Items</span>
            <b>{completedOrder.itemDetails}</b>
          </div>
          <div>
            <span>FEFO Batch Lots</span>
            <b className="tabular">
              {completedOrder.allocatedBatches.length > 0
                ? completedOrder.allocatedBatches.join(', ')
                : 'Allocated in warehouse'}
            </b>
          </div>
          <div>
            <span>5% GST Invoice {completedOrder.invoiceNumber ? `(${completedOrder.invoiceNumber})` : ''}</span>
            <b className="tabular">
              {completedOrder.igst > 0
                ? `IGST ₹${completedOrder.igst.toFixed(2)}`
                : `CGST ₹${completedOrder.cgst.toFixed(2)} + SGST ₹${completedOrder.sgst.toFixed(2)}`}
            </b>
          </div>
          <div>
            <span>Delivering to</span>
            <b>{completedOrder.address}</b>
          </div>
          <div>
            <span>Order total ({completedOrder.paymentMode})</span>
            <b className="tabular">{money(completedOrder.total)}</b>
          </div>
        </div>

        <div className="confirm-actions">
          <button
            type="button"
            className="primary"
            onClick={() => onViewOrder(completedOrder.id)}
          >
            Track Order & GST Invoice <Icon name="arrow" size={16} />
          </button>
          <button type="button" className="outline" onClick={() => go('shop')}>
            Continue shopping
          </button>
        </div>
      </main>
    )
  }

  if (items.length === 0) {
    return (
      <main className="page checkout-empty-page">
        <div className="empty-panel">
          <div className="cart-empty-icon">
            <Icon name="bag" size={26} />
          </div>
          <p className="eyebrow">CHECKOUT</p>
          <h1>Your bag is empty.</h1>
          <p>Build a custom 4, 6, 8, or 10-pack box or pick individual packs before checkout.</p>
          <div className="cart-empty-actions inline-row">
            <button type="button" className="primary" onClick={() => go('box')}>
              Build your box <Icon name="arrow" size={16} />
            </button>
            <button type="button" className="outline" onClick={() => go('shop')}>
              Shop snacks
            </button>
          </div>
        </div>
      </main>
    )
  }

  const applyPromo = async () => {
    const code = promoInput.trim().toUpperCase()
    if (!code) {
      setPromoError('Enter QR100-MORO, PREPAID40, or MORO10.')
      return
    }
    setPromoError('')
    setPromoLoading(true)
    try {
      await validateCouponApi({
        code,
        subtotalPaise: subtotal * 100,
        hasPrepaidDiscount: false,
      })
      onSetPromo(code)
      setUseCredits(false)
      setPromoInput('')
    } catch (err) {
      setPromoError(
        err instanceof ApiError ? err.message : 'Coupon not valid for current subtotal.',
      )
    } finally {
      setPromoLoading(false)
    }
  }

  const finalizeOrderToUi = async (serverOrderId: string) => {
    const freshOrder = await getOrderDetailApi(serverOrderId)
    const mapped = mapServerOrderToUiRecord(freshOrder)
    onServerOrderCompleted?.(mapped)
    setSandboxModal(null)
    setCompletedOrder(mapped)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const handleSandboxOutcome = async (outcome: 'SUCCESSFUL' | 'FAILED') => {
    if (!sandboxModal) return
    setSandboxModal((prev) => (prev ? { ...prev, busy: true, error: undefined } : prev))
    try {
      await simulatePaymentSandboxApi(sandboxModal.session.paymentId, outcome)
      if (outcome === 'FAILED') {
        setSandboxModal((prev) =>
          prev
            ? {
                ...prev,
                busy: false,
                error:
                  'Payment failed via sandbox webhook. Retry payment below or switch to COD.',
              }
            : prev,
        )
        return
      }
      await finalizeOrderToUi(sandboxModal.orderId)
    } catch (err) {
      setSandboxModal((prev) =>
        prev
          ? {
              ...prev,
              busy: false,
              error: err instanceof ApiError ? err.message : 'Payment simulation failed',
            }
          : prev,
      )
    }
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    const nextErrors: CheckoutErrors = {}
    if (!otpVerified) nextErrors.otp = 'Verify WhatsApp OTP before placing your order'
    if (!firstName.trim()) nextErrors.firstName = 'Required'
    if (!lastName.trim()) nextErrors.lastName = 'Required'
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      nextErrors.email = 'Enter a valid email'
    }
    if (phone.replace(/\D/g, '').length < 10) nextErrors.phone = 'Enter 10-digit mobile'
    if (cleanPin.length !== 6) nextErrors.pincode = 'Enter 6-digit Indian pincode'
    if (!street.trim() || street.trim().length < 6) {
      nextErrors.street = 'Include flat / house no. & street for low RTO'
    }
    if (!city.trim()) nextErrors.city = 'Required'
    if (!stateName.trim()) nextErrors.state = 'Required'
    if ((paymentMode === 'Verified COD' || paymentMode === 'Partial COD') && !codWhatsappConfirmed) {
      nextErrors.codConfirm = 'Confirm 1-tap WhatsApp COD verification to continue'
    }

    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return

    setSubmitting(true)
    try {
      const recipientName = `${firstName.trim()} ${lastName.trim()}`
      let useAddressId = selectedAddressId || undefined

      if (!useAddressId && saveNewAddress) {
        try {
          const savedAddr = await createAddressApi({
            recipientName,
            phone: phone.trim(),
            addressLine: street.trim(),
            city: city.trim(),
            state: stateName.trim(),
            stateCode,
            pincode: cleanPin,
            addressType: 'HOME',
            isDefault: addresses.length === 0,
          })
          useAddressId = savedAddr.id
        } catch {
          // Proceed with inline snapshot if saving address fails
        }
      }

      const apiPayMethod = toApiPayMethod(paymentMode)
      const orderResp = await placeOrderApi({
        items: cartItemsToServerLines(items, products),
        address: useAddressId
          ? { addressId: useAddressId }
          : {
              recipientName,
              phone: phone.trim(),
              addressLine: street.trim(),
              city: city.trim(),
              state: stateName.trim(),
              stateCode,
              pincode: cleanPin,
            },
        couponCode: appliedPromo,
        paymentMethod: apiPayMethod,
        creditsToUsePaise: creditsUsed * 100,
        qrSourceBatchCode:
          appliedPromo === 'QR100-MORO' || appliedPromo === 'QR100'
            ? 'MRO-2611-MAS01'
            : undefined,
        idempotencyKey: idempotencyKeyRef.current,
      })

      const serverOrder = orderResp.order
      const orderId = String(serverOrder.id)
      const orderNumber = String(serverOrder.order_number || orderId)

      if (apiPayMethod === 'COD') {
        if (codWhatsappConfirmed) {
          await confirmCodOrderApi(orderId).catch(() => {})
        }
        await finalizeOrderToUi(orderId)
        return
      }

      const session = await createPaymentSessionApi(orderId)
      if (session.alreadyPaid) {
        await finalizeOrderToUi(orderId)
        return
      }

      setSandboxModal({
        orderId,
        orderNumber,
        session,
        rawOrder: serverOrder,
      })
    } catch (err) {
      idempotencyKeyRef.current = `idem_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
      setErrors((prev) => ({
        ...prev,
        submit:
          err instanceof ApiError
            ? err.message
            : 'Unable to place order right now. Please try again.',
      }))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="checkout-page">
      <form className="checkout-form" onSubmit={handleSubmit} noValidate>
        <button type="button" className="back-link" onClick={() => go('shop')}>
          <Icon name="arrowLeft" size={14} /> Continue shopping
        </button>

        <p className="eyebrow">SINGLE-SCREEN INDIA CHECKOUT</p>
        <h1>UPI-first with Smart COD Shield.</h1>

        {/* Step 1 — Real Redis Mobile / WhatsApp OTP */}
        <div className="checkout-section">
          <div className="checkout-section-title">
            <span className="tabular">1</span>
            <h2>WhatsApp OTP Verification</h2>
            {otpVerified && <span className="pill-sage">Verified</span>}
          </div>

          {otpVerified ? (
            <div className="otp-verified-row">
              <span>
                Signed in via WhatsApp OTP as <b>{phone}</b>
              </span>
              <button
                type="button"
                className="link-inline muted"
                onClick={handleSwitchNumber}
              >
                Switch number
              </button>
            </div>
          ) : (
            <div className="otp-checkout-box">
              <div className="otp-row">
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98450 21842"
                  aria-label="WhatsApp mobile number"
                />
                <button
                  type="button"
                  className="outline"
                  disabled={otpBusy}
                  onClick={handleSendOtp}
                >
                  {otpBusy ? 'Sending…' : otpSent ? 'Resend OTP' : 'Send WhatsApp OTP'}
                </button>
              </div>
              {otpSent && (
                <div className="otp-row mt-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={otpInput}
                    onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="Enter 6-digit OTP"
                    aria-label="Enter 6-digit OTP"
                  />
                  <button
                    type="button"
                    className="primary small"
                    disabled={otpBusy || otpInput.trim().length < 6}
                    onClick={handleVerifyOtp}
                  >
                    {otpBusy ? 'Verifying…' : 'Verify OTP'}
                  </button>
                  <small className="sms-countdown tabular">
                    {smsCountdown > 0
                      ? `Resend in ${smsCountdown}s`
                      : 'SMS OTP ready'}
                  </small>
                </div>
              )}
              {devOtp && (
                <p className="dev-otp-hint" role="status">
                  Dev OTP: <b className="tabular">{devOtp}</b>
                </p>
              )}
              {errors.otp && <span className="field-error">{errors.otp}</span>}
            </div>
          )}
        </div>

        {/* Step 2 — Smart Delivery Address & RTO Engine */}
        <div className="checkout-section">
          <div className="checkout-section-title">
            <span className="tabular">2</span>
            <h2>Delivery address & RTO screening</h2>
          </div>

          {otpVerified && addresses.length > 0 && (
            <div className="saved-addr-pills" role="group" aria-label="Saved addresses">
              <span>Saved:</span>
              {addresses.map((addr) => (
                <button
                  key={addr.id}
                  type="button"
                  className={selectedAddressId === addr.id ? 'selected' : ''}
                  onClick={() => {
                    setSelectedAddressId(addr.id)
                    setPhone(addr.phone)
                    setPincode(addr.pincode)
                    setStreet(addr.street)
                    setCity(addr.city)
                    setStateName(addr.state)
                    setStateCode(addr.stateCode)
                  }}
                >
                  {addr.label} · {addr.pincode}
                </button>
              ))}
              <button
                type="button"
                className={selectedAddressId === null ? 'selected' : ''}
                onClick={() => setSelectedAddressId(null)}
              >
                + New address
              </button>
            </div>
          )}

          <div className="test-risk-pills">
            <span>Test Pincode Risk:</span>
            {[
              { pin: '560064', label: '560064 Low' },
              { pin: '302019', label: '302019 Medium' },
              { pin: '800001', label: '800001 High' },
            ].map((item) => (
              <button
                key={item.pin}
                type="button"
                className={cleanPin === item.pin ? 'selected' : ''}
                onClick={() => {
                  setSelectedAddressId(null)
                  setPincode(item.pin)
                }}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="field-grid">
            <label>
              First name
              <input
                autoComplete="given-name"
                value={firstName}
                className={errors.firstName ? 'has-error' : ''}
                onChange={(e) => setFirstName(e.target.value)}
              />
              {errors.firstName && <span className="field-error">{errors.firstName}</span>}
            </label>

            <label>
              Last name
              <input
                autoComplete="family-name"
                value={lastName}
                className={errors.lastName ? 'has-error' : ''}
                onChange={(e) => setLastName(e.target.value)}
              />
              {errors.lastName && <span className="field-error">{errors.lastName}</span>}
            </label>

            <label className="full">
              Email (5% GST tax invoice)
              <input
                type="email"
                autoComplete="email"
                value={email}
                className={errors.email ? 'has-error' : ''}
                onChange={(e) => setEmail(e.target.value)}
              />
              {errors.email && <span className="field-error">{errors.email}</span>}
            </label>

            <label>
              6-digit Pincode
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={pincode}
                className={errors.pincode ? 'has-error' : ''}
                onChange={(e) => {
                  setSelectedAddressId(null)
                  setPincode(e.target.value)
                }}
              />
              {errors.pincode && <span className="field-error">{errors.pincode}</span>}
            </label>

            <div className="pincode-badge-box">
              <span>RTO & Address Score ({rtoAssessment.addressQualityScore}/100)</span>
              <b
                className={`order-status ${
                  riskTier === 'Low'
                    ? 'status-delivered'
                    : riskTier === 'Medium'
                      ? 'status-preparing'
                      : 'status-paid'
                }`}
              >
                {riskTier} Risk · {rtoAssessment.etaDays}
              </b>
            </div>

            <label className="full">
              Flat / House No., Building & Landmark
              <input
                autoComplete="street-address"
                placeholder="e.g. 42, 12th Main Rd, near BDA Complex"
                value={street}
                className={errors.street ? 'has-error' : ''}
                onChange={(e) => {
                  setSelectedAddressId(null)
                  setStreet(e.target.value)
                }}
              />
              {errors.street && <span className="field-error">{errors.street}</span>}
              {!errors.street && rtoAssessment.addressWarnings.length > 0 && (
                <small className="address-quality-hint">
                  Address tip: {rtoAssessment.addressWarnings.join(' · ')}
                </small>
              )}
            </label>

            <label>
              City
              <input
                value={city}
                onChange={(e) => {
                  setSelectedAddressId(null)
                  setCity(e.target.value)
                }}
              />
            </label>

            <label>
              State ({gst.isIntraState ? 'Intra-State KA' : 'Inter-State IGST'})
              <input
                value={stateName}
                onChange={(e) => {
                  setSelectedAddressId(null)
                  setStateName(e.target.value)
                }}
              />
            </label>
          </div>

          {!selectedAddressId && otpVerified && (
            <label className="cod-confirm-check mt-2">
              <input
                type="checkbox"
                checked={saveNewAddress}
                onChange={(e) => setSaveNewAddress(e.target.checked)}
              />
              <span>Save this delivery address to my MORO account</span>
            </label>
          )}
        </div>

        {/* Step 3 — Payment & Smart COD Shield */}
        <div className="checkout-section">
          <div className="checkout-section-title">
            <span className="tabular">3</span>
            <h2>Payment & Smart COD Shield</h2>
          </div>

          <div className="radio-stack mb-4">
            <label className={`radio-row ${deliveryType === 'standard' ? 'selected' : ''}`}>
              <input
                type="radio"
                name="delivery"
                checked={deliveryType === 'standard'}
                onChange={() => setDeliveryType('standard')}
              />
              <div>
                <b>Standard surface ({volumetric.carton.code} 5-ply carton)</b>
                <small>{rtoAssessment.etaDays} · Free at ₹699+</small>
              </div>
              <strong className={`tabular ${qualifiesFreeStandard ? 'text-sage' : ''}`}>
                {qualifiesFreeStandard ? 'FREE' : money(STANDARD_DELIVERY_FEE)}
              </strong>
            </label>

            <label className={`radio-row ${deliveryType === 'express' ? 'selected' : ''}`}>
              <input
                type="radio"
                name="delivery"
                checked={deliveryType === 'express'}
                onChange={() => setDeliveryType('express')}
              />
              <div>
                <b>Express metro dispatch</b>
                <small>Priority next-day delivery across Tier-1 hubs</small>
              </div>
              <strong className="tabular">{money(EXPRESS_DELIVERY_FEE)}</strong>
            </label>
          </div>

          <div className="radio-stack">
            <label className={`radio-row ${paymentMode === 'UPI Intent' ? 'selected' : ''}`}>
              <input
                type="radio"
                name="payment"
                checked={paymentMode === 'UPI Intent'}
                onChange={() => setPaymentMode('UPI Intent')}
              />
              <div>
                <b>Instant UPI Intent (GPay, PhonePe, Paytm — 0% MDR)</b>
                <small>
                  {subtotal >= FREE_DELIVERY_THRESHOLD && !discount
                    ? 'SAVE ₹40 INSTANT PREPAID DISCOUNT applied automatically'
                    : 'Instant FEFO batch lock · Zero COD surcharge'}
                </small>
              </div>
              <span className="pill-sage">SAVE ₹40 PREPAID</span>
            </label>

            <label className={`radio-row ${paymentMode === 'Card' ? 'selected' : ''}`}>
              <input
                type="radio"
                name="payment"
                checked={paymentMode === 'Card'}
                onChange={() => setPaymentMode('Card')}
              />
              <div>
                <b>Debit / Credit Card or Netbanking</b>
                <small>PCI-DSS tokenised gateway · Zero COD fee</small>
              </div>
              <Icon name="shield" size={18} />
            </label>

            {riskTier === 'Low' && (
              <label className={`radio-row ${paymentMode === 'Verified COD' ? 'selected' : ''}`}>
                <input
                  type="radio"
                  name="payment"
                  checked={paymentMode === 'Verified COD'}
                  onChange={() => setPaymentMode('Verified COD')}
                />
                <div>
                  <b>Verified Cash on Delivery (WhatsApp 1-Tap Confirm)</b>
                  <small>Unconfirmed orders auto-cancel after 24h</small>
                </div>
                <strong className="tabular">+{money(COD_HANDLING_FEE)}</strong>
              </label>
            )}

            {riskTier === 'Medium' && (
              <label className={`radio-row ${paymentMode === 'Partial COD' ? 'selected' : ''}`}>
                <input
                  type="radio"
                  name="payment"
                  checked={paymentMode === 'Partial COD'}
                  onChange={() => setPaymentMode('Partial COD')}
                />
                <div>
                  <b>Partial COD ({money(PARTIAL_COD_DEPOSIT)} via UPI upfront)</b>
                  <small>Medium-RTO pincode · Pay balance in cash on delivery</small>
                </div>
                <strong className="tabular">+{money(COD_HANDLING_FEE)}</strong>
              </label>
            )}

            {riskTier === 'High' && (
              <div className="cod-blocked-note" role="status">
                <Icon name="alert" size={16} />
                <span>
                  COD is disabled for pincode <b>{cleanPin}</b> (High RTO score{' '}
                  {rtoAssessment.score}/100). Use Instant UPI Intent above to unlock your ₹40
                  prepaid discount.
                </span>
              </div>
            )}
          </div>

          {(paymentMode === 'Verified COD' || paymentMode === 'Partial COD') && (
            <label className="cod-confirm-check">
              <input
                type="checkbox"
                checked={codWhatsappConfirmed}
                onChange={(e) => setCodWhatsappConfirmed(e.target.checked)}
              />
              <span>
                Send 1-tap WhatsApp COD confirmation to {phone || 'my mobile'} (24h auto-cancel if
                unconfirmed).
              </span>
            </label>
          )}
          {errors.codConfirm && <span className="field-error">{errors.codConfirm}</span>}
        </div>

        {errors.submit && (
          <p className="checkout-submit-err" role="alert">
            {errors.submit}
          </p>
        )}

        <button type="submit" className="primary wide mobile-submit" disabled={submitting}>
          {submitting
            ? 'Allocating FEFO batches…'
            : paymentMode === 'Partial COD'
              ? `Pay ${money(PARTIAL_COD_DEPOSIT)} UPI deposit · Order`
              : `Place order · ${money(total)}`}
          <Icon name="arrow" size={16} />
        </button>
      </form>

      <aside className="order-summary" aria-label="Order summary">
        <h2>
          Your order <span className="tabular">{pouchCount}</span>
        </h2>

        <div className="carton-summary-pill tabular">
          <Icon name="box" size={14} /> {volumetric.carton.code} ({volumetric.carton.dims} ·{' '}
          {volumetric.slabLabel})
        </div>

        <div className="order-items-stack">
          {items.map((item) => {
            if (item.kind === 'pouch') {
              const product = products.find((p) => p.id === item.productId)
              if (!product) return null
              return (
                <div className="order-item" key={item.id}>
                  <div className="order-thumb" style={{ backgroundColor: product.color }}>
                    <img src={PRODUCT_IMAGES[product.id]} alt={product.name} />
                  </div>
                  <div>
                    <b>{product.name}</b>
                    <span>
                      {product.weight} · {product.oilType} · Qty {item.quantity}
                    </span>
                  </div>
                  <strong className="tabular">{money(product.price * item.quantity)}</strong>
                </div>
              )
            }

            const box = computeBoxPricing(
              item.counts,
              item.tierSize,
              products,
              item.isSubscription,
            )
            return (
              <div className="order-item" key={item.id}>
                <div className="order-thumb">
                  <BoxThumb
                    counts={item.counts}
                    products={products}
                    badgeText={`${item.tierSize}×`}
                  />
                </div>
                <div>
                  <b>
                    {BOX_TIERS[item.tierSize].label}
                    {item.quantity > 1 ? ` × ${item.quantity}` : ''}
                  </b>
                  <span>{summarizeBoxCounts(item.counts, products)}</span>
                  <button
                    type="button"
                    onClick={() =>
                      onEditBox(item.id, item.tierSize, item.counts, item.isSubscription)
                    }
                  >
                    Edit box
                  </button>
                </div>
                <strong className="tabular">{money(box.finalTotal * item.quantity)}</strong>
              </div>
            )
          })}

          {freeGiftEligible && (
            <div className="order-item">
              <div className="order-thumb" style={{ backgroundColor: '#5d6e50' }}>
                <img src={PRODUCT_IMAGES[3]} alt="Free 60g Trial Pouch" />
              </div>
              <div>
                <b>Free 60g Trial Pouch</b>
                <span>Tier 2 ₹899+ Gift (Curry Leaf & Garlic)</span>
              </div>
              <strong className="tabular text-sage">FREE</strong>
            </div>
          )}
        </div>

        <div className="promo-block">
          {appliedPromo ? (
            <div className="promo-applied">
              <span>
                Promo <b>{appliedPromo}</b>{' '}
                {promoValidForSubtotal
                  ? `(${PROMO_CODES[appliedPromo]?.label})`
                  : `(Requires ${money(PROMO_CODES[appliedPromo]?.minSubtotal || 699)})`}
              </span>
              <button
                type="button"
                className="link-inline"
                onClick={() => onSetPromo(null)}
              >
                Remove
              </button>
            </div>
          ) : (
            <>
              <div className="promo">
                <input
                  placeholder="Promo: QR100-MORO or PREPAID40"
                  aria-label="Promo code"
                  value={promoInput}
                  onChange={(e) => setPromoInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      void applyPromo()
                    }
                  }}
                />
                <button type="button" onClick={applyPromo} disabled={promoLoading}>
                  {promoLoading ? '...' : 'Apply'}
                </button>
              </div>
              {promoError && <p className="promo-error">{promoError}</p>}
            </>
          )}
        </div>

        {loyaltyBalance > 0 && (
          <label className={`credits-toggle ${!creditsAllowed ? 'disabled' : ''}`}>
            <input
              type="checkbox"
              disabled={!creditsAllowed}
              checked={useCredits && creditsAllowed}
              onChange={(e) => setUseCredits(e.target.checked)}
            />
            <div>
              <b>Use Crunch Credits ({money(loyaltyBalance)} available)</b>
              <small>
                {discount || autoPrepaidDiscount
                  ? 'Non-stackable with active promo or prepaid discount'
                  : subtotal < 500
                    ? 'Available on orders ≥ ₹500'
                    : `Save up to ${money(Math.min(loyaltyBalance, Math.round(subtotal * 0.25)))}`}
              </small>
            </div>
          </label>
        )}

        <div className="totals">
          <p>
            <span>Subtotal</span>
            <b className="tabular">{money(subtotal)}</b>
          </p>
          {discount > 0 && (
            <p className="text-sage">
              <span>Promo ({appliedPromo})</span>
              <b className="tabular">−{money(discount)}</b>
            </p>
          )}
          {autoPrepaidDiscount > 0 && (
            <p className="text-sage">
              <span>Instant UPI Prepaid Discount</span>
              <b className="tabular">−{money(autoPrepaidDiscount)}</b>
            </p>
          )}
          {creditsUsed > 0 && (
            <p className="text-sage">
              <span>Crunch Credits</span>
              <b className="tabular">−{money(creditsUsed)}</b>
            </p>
          )}
          <p>
            <span>Shipping</span>
            <b className={`tabular ${deliveryFee === 0 ? 'text-sage' : ''}`}>
              {deliveryFee === 0 ? 'FREE' : money(deliveryFee)}
            </b>
          </p>
          {codFee > 0 && (
            <p>
              <span>COD handling fee</span>
              <b className="tabular">{money(codFee)}</b>
            </p>
          )}
          <p className="gst-line">
            <span>
              Included 5% GST ({gst.isIntraState ? 'CGST 2.5% + SGST 2.5%' : 'IGST 5%'})
            </span>
            <b className="tabular">₹{(gst.gstPaise / 100).toFixed(2)}</b>
          </p>
          <p className="total">
            <span>Total</span>
            <b className="tabular">{money(total)}</b>
          </p>
        </div>

        <button
          type="button"
          className="primary wide desktop-submit"
          disabled={submitting}
          onClick={(e) => {
            const form = e.currentTarget.closest('.checkout-page')?.querySelector('form')
            form?.requestSubmit()
          }}
        >
          {submitting
            ? 'Processing…'
            : paymentMode === 'Partial COD'
              ? `Pay ${money(PARTIAL_COD_DEPOSIT)} via UPI · Order`
              : `Pay ${money(total)}`}
          <Icon name="arrow" size={16} />
        </button>

        <small className="secure-note">
          <Icon name="shield" size={15} /> Cashfree 0% MDR UPI · 5% GST invoice included.
        </small>
      </aside>

      {sandboxModal && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Cashfree Sandbox Payment">
          <div className="modal-card sandbox-pay-modal">
            <p className="eyebrow">CASHFREE SANDBOX GATEWAY ({sandboxModal.session.mode})</p>
            <h2>Complete Payment for {sandboxModal.orderNumber}</h2>
            <p className="sandbox-pay-amt tabular">
              Amount Due: <strong>{money(Math.round((sandboxModal.session.amountPaise ?? 0) / 100))}</strong>
            </p>
            <p className="sandbox-pay-meta tabular">
              Session ID: {sandboxModal.session.paymentSessionId} · FEFO inventory held for 15 min
            </p>
            {sandboxModal.error && (
              <p className="checkout-submit-err" role="alert">
                {sandboxModal.error}
              </p>
            )}
            <div className="sandbox-pay-actions">
              <button
                type="button"
                className="primary wide"
                disabled={sandboxModal.busy}
                onClick={() => void handleSandboxOutcome('SUCCESSFUL')}
              >
                {sandboxModal.busy ? 'Confirming Webhook…' : 'Simulate Payment Success (Webhook)'}
              </button>
              <button
                type="button"
                className="outline wide"
                disabled={sandboxModal.busy}
                onClick={() => void handleSandboxOutcome('FAILED')}
              >
                Simulate Failed Payment
              </button>
              <button
                type="button"
                className="link-inline muted"
                disabled={sandboxModal.busy}
                onClick={() => setSandboxModal(null)}
              >
                Cancel modal
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  )
}
