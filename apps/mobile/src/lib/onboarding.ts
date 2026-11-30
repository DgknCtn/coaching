import { useSyncExternalStore } from 'react'
import { prefs } from './prefs'

// Tanıtım bir kez gösterilir. Durum cihazda (kişisel veri yok); kök
// yerleşim değişikliği anında görsün diye küçük bir depo.

export type OnboardingRole = 'teacher' | 'student' | 'parent'

let onboarded: boolean | null = null
let role: OnboardingRole | null = null
const listeners = new Set<() => void>()
const emit = () => listeners.forEach(l => l())

void prefs.onboarded().then(v => {
  onboarded = v
  emit()
})

export const onboarding = {
  setRole(r: OnboardingRole) {
    role = r
    emit()
  },
  role: () => role,
  async complete() {
    await prefs.setOnboarded(true)
    onboarded = true
    emit()
  },
}

export function useOnboarded(): boolean | null {
  return useSyncExternalStore(
    cb => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => onboarded
  )
}

export function useOnboardingRole(): OnboardingRole | null {
  return useSyncExternalStore(
    cb => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => role
  )
}
