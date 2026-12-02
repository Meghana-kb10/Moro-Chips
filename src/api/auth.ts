import type { AddressRecord } from '../types'
import { apiFetch } from './client'

export interface ServerUserProfile {
  id: string
  name: string | null
  phone: string
  email: string | null
  role: string
  loyalty_points?: number
  loyaltyPoints?: number
  rto_strike_count?: number
  referral_code?: string | null
}

export interface ServerAddress {
  id: string
  recipient_name: string
  phone: string
  address_line: string
  city: string
  state: string
  state_code: string
  pincode: string
  landmark?: string | null
  address_type: 'HOME' | 'OFFICE' | 'OTHER'
  is_default: boolean
}

export function mapServerAddressToUi(a: ServerAddress): AddressRecord {
  return {
    id: a.id,
    label: a.address_type === 'OFFICE' ? 'Office' : a.address_type === 'OTHER' ? 'Other' : 'Home',
    recipient: a.recipient_name,
    street: a.address_line,
    city: a.city,
    state: a.state,
    stateCode: a.state_code,
    pincode: a.pincode,
    phone: a.phone,
    isDefault: a.is_default,
  }
}

export async function sendOtpApi(phone: string) {
  return apiFetch<{
    phone: string
    sent: boolean
    expiresInSeconds: number
    resendCooldownSeconds: number
    devOtp?: string
  }>('/api/auth/send-otp', {
    method: 'POST',
    body: JSON.stringify({ phone }),
  })
}

export async function verifyOtpApi(phone: string, otp: string) {
  return apiFetch<{ user: ServerUserProfile }>('/api/auth/verify-otp', {
    method: 'POST',
    body: JSON.stringify({ phone, otp }),
  })
}

export async function fetchMeApi() {
  return apiFetch<ServerUserProfile>('/api/auth/me')
}

export async function updateMeApi(body: { name?: string; email?: string }) {
  return apiFetch<ServerUserProfile>('/api/auth/me', {
    method: 'PATCH',
    body: JSON.stringify(body),
  })
}

export async function logoutApi() {
  return apiFetch<{ loggedOut: boolean }>('/api/auth/logout', { method: 'POST' })
}

export async function fetchAddressesApi() {
  return apiFetch<ServerAddress[]>('/api/addresses')
}

export async function createAddressApi(payload: {
  recipientName: string
  phone: string
  addressLine: string
  city: string
  state: string
  stateCode: string
  pincode: string
  landmark?: string
  addressType?: 'HOME' | 'OFFICE' | 'OTHER'
  isDefault?: boolean
}) {
  return apiFetch<ServerAddress>('/api/addresses', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export async function updateAddressApi(
  id: string,
  payload: Partial<{
    recipientName: string
    phone: string
    addressLine: string
    city: string
    state: string
    stateCode: string
    pincode: string
    isDefault: boolean
  }>,
) {
  return apiFetch<ServerAddress>(`/api/addresses/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}

export async function deleteAddressApi(id: string) {
  return apiFetch<{ deleted: boolean }>(`/api/addresses/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  })
}
