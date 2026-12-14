import AsyncStorage from '@react-native-async-storage/async-storage'

// HAREKETSİZLİKTE OTURUM KAPANIR (K-04, 14.12.2026): öğrenci ve veli
// uygulamayı 30 gün hiç açmazsa oturum kapanır; tekrar kullanıcı adı ve
// PIN ister. Paylaşılan ya da el değiştiren telefonda eski oturum açık
// kalmasın. Öğretmen etkilenmez (biyometrik kilit ve kendi şifresi var).
//
// Damga yalnız bu cihazda tutulur (AsyncStorage); sunucuya gitmez.

export const INACTIVITY_DAYS = 30
const KEY = 'iz.lastActiveAt'
const DAY_MS = 24 * 60 * 60 * 1000

/** Hareketsizlik kuralı yalnız bu panellerde geçerli. */
export function appliesTo(area: string | null | undefined): boolean {
  return area === 'student' || area === 'parent'
}

/** Son etkinlikten bu yana `days` günden fazla geçtiyse true. Damga yoksa false (ilk açılış). */
export function isInactive(lastActiveAt: number | null, now: number, days = INACTIVITY_DAYS): boolean {
  if (lastActiveAt === null || !Number.isFinite(lastActiveAt)) return false
  return now - lastActiveAt > days * DAY_MS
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
