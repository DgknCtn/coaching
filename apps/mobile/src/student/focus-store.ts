import { useEffect, useSyncExternalStore } from 'react'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { parseRunning, type RunningFocus } from '@iz/shared/focus'

// ÇALIŞAN SAYAÇ. Başlangıç anı cihazda durur: uygulama kapansa, telefon
// yeniden açılsa da süre doğru hesaplanır; arka planda hiçbir şey çalışmaz.
// Anahtar öğrenciye özeldir: ortak telefonda kardeşin süresi karışmaz.

let owner: string | null = null
let current: RunningFocus | null = null
const listeners = new Set<() => void>()
const key = (studentId: string) => `focus.running.v1:${studentId}`

function set(next: RunningFocus | null) {
  current = next
  listeners.forEach(l => l())
}

export async function openFocus(studentId: string) {
  if (owner === studentId) return
  owner = studentId
  set(null)
  const saved = parseRunning(await AsyncStorage.getItem(key(studentId)).catch(() => null))
  // Okuma sürerken öğrenci değiştiyse ya da yeni sayaç başladıysa eskisi yazılmaz.
  if (owner === studentId && current === null) set(saved)
}

export function writeFocus(next: RunningFocus | null) {
  set(next)
  if (!owner) return
  void (next ? AsyncStorage.setItem(key(owner), JSON.stringify(next)) : AsyncStorage.removeItem(key(owner))).catch(() => {})
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => void listeners.delete(l)
}

export function useRunningFocus(studentId: string | undefined): RunningFocus | null {
  useEffect(() => {
    if (studentId) void openFocus(studentId)
  }, [studentId])
  return useSyncExternalStore(subscribe, () => current)
}

export function resetFocusForTests() {
  owner = null
  set(null)
}
