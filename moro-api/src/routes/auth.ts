import { Router, type Router as ExpressRouter } from 'express'
import { z } from 'zod'
import { env } from '../config/env.js'
import { prisma } from '../db/prisma.js'
import { requireAuth } from '../middleware/auth.js'
import { sendMobileOtp, verifyMobileOtp } from '../services/authService.js'

export const authRouter: ExpressRouter = Router()

const sendOtpSchema = z.object({
  phone: z.string().min(10).max(16),
})

const verifyOtpSchema = z.object({
  phone: z.string().min(10).max(16),
  otp: z.string().min(4).max(8),
})

const profilePatchSchema = z.object({
  name: z.string().min(1).max(120).optional(),
  email: z.string().email().optional(),
})

authRouter.post('/send-otp', async (req, res, next) => {
  try {
    const { phone } = sendOtpSchema.parse(req.body)
    const result = await sendMobileOtp(phone)
    res.json({ ok: true, data: result })
  } catch (err) {
    next(err)
  }
})

authRouter.post('/verify-otp', async (req, res, next) => {
  try {
    const { phone, otp } = verifyOtpSchema.parse(req.body)
    const { token, user } = await verifyMobileOtp(phone, otp)

    res.cookie('moro_session', token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: env.NODE_ENV === 'production',
      maxAge: 7 * 24 * 60 * 60 * 1000,
      path: '/',
    })

    res.json({ ok: true, data: { user } })
  } catch (err) {
    next(err)
  }
})

authRouter.post('/logout', (_req, res) => {
  res.clearCookie('moro_session', { path: '/' })
  res.json({ ok: true, data: { loggedOut: true } })
})

authRouter.get('/me', requireAuth, async (req, res, next) => {
  try {
    const user = await prisma.users.findUnique({
      where: { id: req.user!.id },
      select: {
        id: true,
        name: true,
        phone: true,
        email: true,
        role: true,
        loyalty_points: true,
        rto_strike_count: true,
        referral_code: true,
        communication_preferences: true,
      },
    })
    res.json({ ok: true, data: user })
  } catch (err) {
    next(err)
  }
})

authRouter.patch('/me', requireAuth, async (req, res, next) => {
  try {
    const body = profilePatchSchema.parse(req.body)
    const updated = await prisma.users.update({
      where: { id: req.user!.id },
      data: { ...body, updated_at: new Date() },
      select: { id: true, name: true, phone: true, email: true, role: true },
    })
    res.json({ ok: true, data: updated })
  } catch (err) {
    next(err)
  }
})
