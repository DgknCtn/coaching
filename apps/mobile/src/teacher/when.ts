import { localDateString } from '@iz/shared/homework-status'
import { zonedWallTimeToInstant } from '@iz/shared/service-structure'

// TARİH + SAAT SEÇİMİ (ders taşı / ders ekle) — saf. Duvar saati
// İstanbul'a göre yorumlanır (web datetime-local ile aynı sonuç); cihaz
// başka saat dilimindeyse ders kaymaz.

/** 'YYYY-MM-DD' gün listesi: bugünden `back` gün önce → `ahead` gün sonra. */
export function dayRange(back: number, ahead: number, now: Date = new Date()): string[] {
  const today = localDateString(now)
  const base = Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1, Number(today.slice(8, 10)))
  return Array.from({ length: back + ahead + 1 }, (_, i) => new Date(base + (i - back) * 86_400_000).toISOString().slice(0, 10))
}

/** "9:5" / "09.30" / "0930" → "09:30"; geçersizse null. */
export function normalizeTime(raw: string): string | null {
  const t = raw.trim().replace('.', ':')
  const m = /^(\d{1,2}):?(\d{2})$/.exec(t)
  if (!m) return null
  const h = Number(m[1])
  const min = Number(m[2])
  if (h > 23 || min > 59) return null
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`
}

/** Gün + saat → ISO anı (İstanbul duvar saati). */
export function wallToIso(day: string, time: string): string | null {
  const t = normalizeTime(time)
  if (!t || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return null
  const [y, mo, d] = day.split('-').map(Number)
  const [h, mi] = t.split(':').map(Number)
  return zonedWallTimeToInstant(y, mo, d, h, mi).toISOString()
}

/** ISO anı → İstanbul gün + saat (formu mevcut oturumla doldurmak için). */
export function isoToWall(iso: string): { day: string; time: string } {
  const d = new Date(iso)
  const time = new Intl.DateTimeFormat('tr-TR', { timeZone: 'Europe/Istanbul', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d)
  return { day: localDateString(d), time }
}
