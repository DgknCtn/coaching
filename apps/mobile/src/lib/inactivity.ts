import AsyncStorage from '@react-native-async-storage/async-storage'

// HAREKETSİZLİKTE OTURUM KAPANIR (K-04): uygulama bu süre hiç açılmazsa
// oturum kapanır, tekrar giriş ister. Paylaşılan ya da el değiştiren
// telefonda eski oturum açık kalmasın. Süreler (14.12.2026 kararları):
// öğrenci/veli 30 gün, öğretmen 14 gün, admin 12 saat.
//
// Damga yalnız bu cihazda tutulur (AsyncStorage); sunucuya gitmez.

const KEY = 'iz.lastActiveAt'
const HOUR_MS = 60 * 60 * 1000
const DAY_MS = 24 * HOUR_MS

export const INACTIVITY_LIMIT_MS = {
  student: 30 * DAY_MS,
  parent: 30 * DAY_MS,
  teacher: 14 * DAY_MS,
  admin: 12 * HOUR_MS,
} as const

/** Panelin hareketsizlik sınırı; tanımsız panelde kural yok (null). */
export function limitFor(area: string | null | undefined): number | null {
  return area && area in INACTIVITY_LIMIT_MS ? INACTIVITY_LIMIT_MS[area as keyof typeof INACTIVITY_LIMIT_MS] : null
}

/** Son etkinlikten bu yana `limitMs`'den fazla geçtiyse true. Damga yoksa false (ilk açılış). */
export function isInactive(lastActiveAt: number | null, now: number, limitMs: number): boolean {
  if (lastActiveAt === null || !Number.isFinite(lastActiveAt)) return false
  return now - lastActiveAt > limitMs
}

export async function lastActivity(): Promise<number | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY)
    const n = raw === null ? NaN : Number(raw)
    return Number.isFinite(n) ? n : null
  } catch {
    return null
  }
}

export async function recordActivity(now = Date.now()): Promise<void> {
  try {
    await AsyncStorage.setItem(KEY, String(now))
  } catch {
    // Damga yazılamazsa kural bir sonraki açılışta yine çalışır; kullanıcıyı engellemez.
  }
}

export async function clearActivity(): Promise<void> {
  try {
    await AsyncStorage.removeItem(KEY)
  } catch {
    // Yok sayılır: çıkış asıl işini (yerel oturumu kapatmak) zaten yaptı.
  }
}
