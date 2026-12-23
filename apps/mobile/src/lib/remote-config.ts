import { useSyncExternalStore } from 'react'

// Sunucudan gelen açık/kapalı kararlar (/api/mobile/config; version-gate
// okur). Yanıt gelmediyse kapalı sayılır.
let signup = false
const listeners = new Set<() => void>()

export function setRemoteConfig(config: { signup?: boolean }) {
  signup = config.signup === true
  listeners.forEach(l => l())
}

/** Uygulamadan öğretmen hesabı açılabiliyor mu? */
export const useSignupOpen = () =>
  useSyncExternalStore(
    cb => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => signup
  )
