'use client'

/**
 * SAYFANIN DÜZENDEKİ YERİ. Kendisi bir şey çizmez, çocuğunu olduğu gibi verir.
 *
 * Hata ekranı (error.tsx) ayrı bir dosyada iner. O inene kadar sayfa React için
 * "geç gelen düğüm"dür. Düğüm bir HTML öğesinin (<main>, <div>) doğrudan çocuğuysa
 * Next 15'in içindeki React, öğeyi yeniden denerken yerini kaybeder: hata #418
 * verir, sunucudan gelen sayfayı atıp baştan çizer. Bu bileşen araya girince
 * yeniden deneme öğede değil burada olur.
 *
 * Next 16'daki React'te düzeltilmiş; oraya geçilince silinebilir.
 */
export function PageSlot({ children }: { children: React.ReactNode }) {
  return children
}
