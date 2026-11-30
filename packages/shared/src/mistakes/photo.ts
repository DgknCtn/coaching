// HATA DEFTERİ FOTOĞRAF SINIRLARI — web (canvas) ve mobil
// (expo-image-manipulator) aynı değerlerle sıkıştırır. Depolama alanı
// (161, mistake-photos) en çok 600 KB kabul eder.

export const MAX_EDGE = 1280
export const TARGET_BYTES = 200 * 1024
export const MAX_BYTES = 600 * 1024
export const MAX_PHOTOS_PER_MISTAKE = 2

/** Oranı koruyarak en uzun kenarı `max`a sığdırır; küçük görsel büyütülmez. */
export function fitWithin(width: number, height: number, max = MAX_EDGE): { width: number; height: number } {
  const longest = Math.max(width, height)
  if (longest <= max) return { width, height }
  const k = max / longest
  return { width: Math.round(width * k), height: Math.round(height * k) }
}

/** Denenecek kalite basamakları (yüksekten düşüğe). */
export const QUALITY_STEPS = [0.8, 0.7, 0.6, 0.5, 0.4]
