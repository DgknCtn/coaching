/**
 * Nokta ayrımlı sürüm karşılaştırması: "1.2.10" ≥ "1.2.9".
 * Zorunlu güncelleme kontrolü (web: /api/mobile/config, mobil: açılış) aynı
 * fonksiyonu kullanır.
 */
export function versionAtLeast(version: string, min: string): boolean {
  const a = version.split('.').map(n => Number.parseInt(n, 10) || 0)
  const b = min.split('.').map(n => Number.parseInt(n, 10) || 0)
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const d = (a[i] ?? 0) - (b[i] ?? 0)
    if (d !== 0) return d > 0
  }
  return true
}
