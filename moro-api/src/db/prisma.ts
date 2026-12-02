import { PrismaClient } from '@prisma/client'
import { env } from '../config/env.js'

const globalForPrisma = global as unknown as { prisma: PrismaClient }

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.DEBUG_PRISMA_QUERIES === 'true' ? ['query', 'error', 'warn'] : ['error'],
  })

if (env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma

export async function disconnectPrisma(): Promise<void> {
  await prisma.$disconnect()
}
