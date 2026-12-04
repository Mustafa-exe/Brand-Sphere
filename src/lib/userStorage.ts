import { auth } from '@/lib/firebase'

export function userStorageKey(key: string): string {
  const uid = auth.currentUser?.uid
  return `brand-sphere:${uid || 'anonymous'}:${key}`
}
