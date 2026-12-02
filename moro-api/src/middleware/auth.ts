import type { NextFunction, Request, Response } from 'express'
import { prisma } from '../db/prisma.js'
import { verifySessionToken } from '../services/authService.js'
import { AppError } from './errorHandler.js'

export interface AuthenticatedUser {
  id: string
  phone: string
  role: string
  status: string
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser
    }
  }
}

function extractToken(req: Request): string | null {
  const cookieToken = req.cookies?.moro_session
  if (typeof cookieToken === 'string' && cookieToken.length > 0) return cookieToken
  const auth = req.headers.authorization
  if (auth?.startsWith('Bearer ')) return auth.slice(7).trim()
  return null
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const token = extractToken(req)
    if (!token) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authentication required')
    }
    const claims = await verifySessionToken(token)
    const user = await prisma.users.findUnique({
      where: { id: claims.sub },
      select: { id: true, phone: true, role: true, status: true },
    })
    if (!user || user.status !== 'ACTIVE') {
      throw new AppError(401, 'UNAUTHORIZED', 'Account inactive or not found')
    }
    req.user = user
    next()
  } catch (err) {
    if (err instanceof AppError) {
      next(err)
      return
    }
    next(new AppError(401, 'UNAUTHORIZED', 'Session expired or invalid'))
  }
}

export async function optionalAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const token = extractToken(req)
    if (token) {
      const claims = await verifySessionToken(token)
      const user = await prisma.users.findUnique({
        where: { id: claims.sub },
        select: { id: true, phone: true, role: true, status: true },
      })
      if (user && user.status === 'ACTIVE') req.user = user
    }
  } catch {
    // Optional auth ignores stale cookie
  }
  next()
}
