const configuredBase = import.meta.env.VITE_API_BASE_URL as string | undefined
const hasConfiguredBase = configuredBase !== undefined
const isLocalhost =
  typeof window !== 'undefined' &&
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')

export const API_BASE_URL = hasConfiguredBase
  ? configuredBase
  : isLocalhost
    ? 'http://localhost:4000'
    : ''

export const HAS_BACKEND_API = hasConfiguredBase || isLocalhost

export interface ApiEnvelope<T> {
  ok: boolean
  data?: T
  error?: { code: string; message: string; details?: unknown }
}

export class ApiError extends Error {
  status: number
  code: string
  details?: unknown

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.details = details
  }
}

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  if (!HAS_BACKEND_API) {
    throw new ApiError(503, 'API_UNCONFIGURED', 'Live API is not configured for this preview')
  }

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  })

  const json = (await res.json().catch(() => ({}))) as ApiEnvelope<T> & T
  if (!res.ok) {
    const code = json?.error?.code || `HTTP_${res.status}`
    const message = json?.error?.message || `Request failed (${res.status})`
    throw new ApiError(res.status, code, message, json?.error?.details)
  }
  return (json.data !== undefined ? json.data : json) as T
}

export async function apiFetchBlob(path: string, init?: RequestInit): Promise<Blob> {
  if (!HAS_BACKEND_API) {
    throw new ApiError(503, 'API_UNCONFIGURED', 'Live API is not configured for this preview')
  }

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    credentials: 'include',
  })
  if (!res.ok) {
    const json = (await res.json().catch(() => ({}))) as ApiEnvelope<unknown>
    throw new ApiError(
      res.status,
      json?.error?.code || `HTTP_${res.status}`,
      json?.error?.message || `Download failed (${res.status})`,
    )
  }
  return res.blob()
}
