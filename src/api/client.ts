export const API_BASE_URL =
  (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? 'http://localhost:4000'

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
