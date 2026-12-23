import { parseRunning, type RunningFocus } from '@iz/shared/focus'

// ÇALIŞAN SAYAÇ. Başlangıç tarayıcıda tutulur: sayfa değişince, yenilenince
// ya da sekme kapanıp açılınca sürer; öbür sekme de aynı sayacı görür.
// Anahtar öğrenciye özeldir: ortak bilgisayarda kardeşin süresi karışmaz.

let owner: string | null = null
let current: RunningFocus | null = null
const listeners = new Set<() => void>()
const key = () => `iz-odak:${owner}`

function set(next: RunningFocus | null) {
  current = next
  listeners.forEach(l => l())
}

const onStorage = (e: StorageEvent) => {
  if (owner && e.key === key()) set(parseRunning(e.newValue))
}

/** Şerit açılırken bir kez: sayacın kime ait olduğunu bildirir ve sürenini okur. */
export function openFocusStore(studentId: string) {
  owner = studentId
  let raw: string | null = null
  try {
    raw = localStorage.getItem(key())
  } catch {}
  set(parseRunning(raw))
  window.addEventListener('storage', onStorage)
  return () => window.removeEventListener('storage', onStorage)
}

export function writeFocus(next: RunningFocus | null) {
  // Depolama kapalıysa sayaç yine çalışır, yalnız yenilemede sıfırlanır.
  try {
    if (next) localStorage.setItem(key(), JSON.stringify(next))
    else localStorage.removeItem(key())
  } catch {}
  set(next)
}

export function subscribeFocus(l: () => void) {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}
export const getFocus = () => current
export const getServerFocus = () => null
