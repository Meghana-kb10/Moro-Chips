import { createHmac, randomInt, timingSafeEqual } from 'node:crypto'
import { SignJWT, jwtVerify } from 'jose'
import { env } from '../config/env.js'
import { prisma } from '../db/prisma.js'
import { redis } from '../db/redis.js'
import { AppError } from '../middleware/errorHandler.js'
import { logger } from '../utils/logger.js'
import { newId } from '../utils/orderNo.js'

const secretKey = new TextEncoder().encode(env.JWT_SECRET)

export interface AuthPayload {
  sub: string
  phone: string
  role: string
}

export function normalizeIndianPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '')
  if (digits.length === 10) return `+91${digits}`
  if (digits.length === 12 && digits.startsWith('91')) return `+${digits}`
  if (raw.startsWith('+') && digits.length >= 10) return `+${digits}`
  throw new AppError(400, 'INVALID_PHONE', 'Enter a valid 10-digit Indian mobile number')
}

function hashOtp(phone: string, otp: string): string {
  return createHmac('sha256', env.JWT_SECRET).update(`${phone}:${otp}`).digest('hex')
}

export async function sendMobileOtp(rawPhone: string) {
  const phone = normalizeIndianPhone(rawPhone)
  const cooldownKey = `otp:cooldown:${phone}`
  const rateKey = `otp:rate:${phone}`
  const otpKey = `otp:code:${phone}`
  const attemptKey = `otp:attempts:${phone}`

  const onCooldown = await redis.ttl(cooldownKey)
  if (onCooldown > 0) {
    throw new AppError(429, 'OTP_COOLDOWN', `Please wait ${onCooldown}s before requesting another OTP`, {
      retryAfterSeconds: onCooldown,
    })
  }

  const reqCount = await redis.incr(rateKey)
  if (reqCount === 1) await redis.expire(rateKey, 15 * 60)
  if (reqCount > 5) {
    throw new AppError(429, 'OTP_RATE_LIMITED', 'Too many OTP requests. Try again after 15 minutes.')
  }

  const otp = String(randomInt(100000, 999999))
  const digest = hashOtp(phone, otp)

  await redis.set(otpKey, digest, 'EX', 5 * 60)
  await redis.set(cooldownKey, '1', 'EX', 15)
  await redis.del(attemptKey)

  if (env.NODE_ENV !== 'production') {
    logger.info({ phone, otp }, '[DEV OTP] Generated verification code')
  }

  return {
    phone,
    sent: true,
    expiresInSeconds: 300,
    resendCooldownSeconds: 15,
    channel: env.WHATSAPP_PROVIDER_KEY ? 'whatsapp' : 'dev_console',
    ...(env.NODE_ENV === 'development' || env.NODE_ENV === 'test' ? { devOtp: otp } : {}),
  }
}

export async function verifyMobileOtp(rawPhone: string, otp: string) {
  const phone = normalizeIndianPhone(rawPhone)
  const otpKey = `otp:code:${phone}`
  const attemptKey = `otp:attempts:${phone}`

  const storedDigest = await redis.get(otpKey)
  if (!storedDigest) {
    throw new AppError(400, 'OTP_EXPIRED', 'OTP has expired or was never requested')
  }

  const attempts = await redis.incr(attemptKey)
  if (attempts === 1) await redis.expire(attemptKey, 5 * 60)
  if (attempts > 5) {
    await redis.del(otpKey)
    throw new AppError(429, 'OTP_MAX_ATTEMPTS', 'Too many wrong attempts. Request a new OTP.')
  }

  const candidateDigest = hashOtp(phone, otp.trim())
  const valid =
    candidateDigest.length === storedDigest.length &&
    timingSafeEqual(Buffer.from(candidateDigest), Buffer.from(storedDigest))

  if (!valid) {
    throw new AppError(400, 'INVALID_OTP', 'Incorrect verification code')
  }

  await redis.del(otpKey, attemptKey)

  const existing = await prisma.users.findUnique({ where: { phone } })
  const user =
    existing ??
    (await prisma.users.create({
      data: {
        id: newId('usr'),
        phone,
        role: 'CUSTOMER',
        status: 'ACTIVE',
        updated_at: new Date(),
      },
    }))

  const token = await signSessionToken({
    sub: user.id,
    phone: user.phone,
    role: user.role,
  })

  return {
    token,
    user: {
      id: user.id,
      name: user.name,
      phone: user.phone,
      email: user.email,
      role: user.role,
      loyaltyPoints: user.loyalty_points,
      rtoStrikeCount: user.rto_strike_count,
    },
  }
}

export async function signSessionToken(payload: AuthPayload): Promise<string> {
  return new SignJWT({ phone: payload.phone, role: payload.role })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(payload.sub)
    .setIssuedAt()
    .setExpirationTime(env.JWT_EXPIRES_IN)
    .sign(secretKey)
}

export async function verifySessionToken(token: string): Promise<AuthPayload> {
  const { payload } = await jwtVerify(token, secretKey)
  if (!payload.sub || typeof payload.role !== 'string' || typeof payload.phone !== 'string') {
    throw new AppError(401, 'INVALID_SESSION', 'Invalid authentication session')
  }
  return { sub: payload.sub, phone: payload.phone, role: payload.role }
}
