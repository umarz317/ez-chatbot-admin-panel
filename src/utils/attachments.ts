import { API_BASE_URL } from '../config'

export function resolveAttachmentUrl(value: string | null): string {
  const raw = (value || '').trim()
  if (!raw) {
    return ''
  }
  if (/^https?:\/\//i.test(raw)) {
    return raw
  }
  const base = API_BASE_URL.replace(/\/+$/, '')
  const path = raw.replace(/^\/+/, '')
  return `${base}/${path}`
}
