import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { z } from 'zod'

const envPath = resolve(process.cwd(), '.env')
if (existsSync(envPath) && typeof process.loadEnvFile === 'function') {
  try {
    process.loadEnvFile(envPath)
  } catch {
    // Ignore if already loaded by runtime
  }
}

const envSchema = z.object({
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  REDIS_URL: z.string().min(1, 'REDIS_URL is required'),
  JWT_SECRET: z.string().min(16, 'JWT_SECRET must be at least 16 characters'),
  JWT_EXPIRES_IN: z.string().default('7d'),
  PORT: z.coerce.number().int().positive().default(4000),
  FRONTEND_URL: z.string().default('http://localhost:8443'),
  ORIGIN_STATE: z.string().default('KA'),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  CASHFREE_APP_ID: z.string().optional().default(''),
  CASHFREE_SECRET_KEY: z.string().optional().default(''),
  CASHFREE_WEBHOOK_SECRET: z.string().optional().default('moro_dev_cashfree_webhook_secret'),
  CASHFREE_ENV: z.enum(['sandbox', 'production']).default('sandbox'),
  SHIPROCKET_EMAIL: z.string().optional().default(''),
  SHIPROCKET_PASSWORD: z.string().optional().default(''),
  SHIPROCKET_WEBHOOK_TOKEN: z.string().optional().default('moro_dev_shiprocket_token'),
  WHATSAPP_PROVIDER_KEY: z.string().optional().default(''),
  SMS_PROVIDER_KEY: z.string().optional().default(''),
})

export const env = envSchema.parse(process.env)
