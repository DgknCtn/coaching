import { useSyncExternalStore } from 'react'
import { Platform } from 'react-native'

// Sunucudan gelen açık/kapalı kararlar (/api/mobile/config; version-gate
// okur). Yanıt gelmediyse kapalı sayılır.
let signup = false
let purchaseKey: string | null = null
const listeners = new Set<() => void>()

export function setRemoteConfig(config: { signup?: boolean; purchase?: { ios: string | null; android: string | null } }) {
  signup = config.signup === true
  purchaseKey = config.purchase?.[Platform.OS === 'ios' ? 'ios' : 'android'] ?? null
  listeners.forEach(l => l())
}

const subscribe = (cb: () => void) => {
  listeners.add(cb)
  return () => {
    listeners.delete(cb)
  }
}

/** Uygulamadan öğretmen hesabı açılabiliyor mu? */
export const useSignupOpen = () => useSyncExternalStore(subscribe, () => signup)

/** Mağazanın herkese açık SDK anahtarı; null ise plan ekranı hiçbir yerde görünmez. */
export const usePurchaseKey = () => useSyncExternalStore(subscribe, () => purchaseKey)
