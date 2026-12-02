import type { NextFunction, Request, Response } from 'express'
import type { Role } from '@prisma/client'
import { AppError } from './errorHandler.js'

const STAFF_ROLES: Role[] = [
  'SUPER_ADMIN',
  'PRODUCT_MANAGER',
  'INVENTORY_MANAGER',
  'OPERATIONS_MANAGER',
  'MARKETING_MANAGER',
  'CUSTOMER_SUPPORT',
]

export function requireStaff(req: Request, _res: Response, next: NextFunction): void {
  if (!req.user) {
    next(new AppError(401, 'UNAUTHORIZED', 'Authentication required'))
    return
  }
  if (!STAFF_ROLES.includes(req.user.role as Role)) {
    next(new AppError(403, 'FORBIDDEN', 'Staff role required for this resource'))
    return
  }
  next()
}

export function requireRoles(...allowed: Role[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError(401, 'UNAUTHORIZED', 'Authentication required'))
      return
    }
    const role = req.user.role as Role
    if (role === 'SUPER_ADMIN' || allowed.includes(role)) {
      next()
      return
    }
    next(
      new AppError(
        403,
        'FORBIDDEN_ROLE',
        `Role "${role}" lacks permission for this action`,
      ),
    )
  }
}
