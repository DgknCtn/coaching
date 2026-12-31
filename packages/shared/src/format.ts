// Tarih biçimlendirme — paylaşılan yardımcılar.
//
// Üç yönetim sayfası da satır içi `toLocaleDateString('tr-TR')`
// çağırıyordu; göreli zaman ("5 dk önce") için hiçbir şey yoktu.

import { APP_TIME_ZONE } from './homework-status'

/** `04.09.2026` — tabloda ve kartlarda kullanılan kısa biçim. */
export function formatDateTr(value: string | Date | null | undefined): string {
  if (!value) return '—'
  const d = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleDateString('tr-TR')
}

/** `04.09.2026 14:32` — tek bir olayın ne zaman olduğu önemliyse. */
export function formatDateTimeTr(value: string | Date | null | undefined): string {
  if (!value) return '—'
  const d = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleString('tr-TR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

/**
 * `12 Ekim 2026` — blog yazılarının yayın tarihi.
 *
 * ============================================================
 * NEDEN AYRI BİR BİÇİM VE NEDEN SAAT DİLİMİ AÇIKÇA YAZILI
 *
 * `formatDateTr` yönetim tablosu için: `12.10.2026` dar bir hücreye
 * sığıyor. Bir yazının altında ise okunur tarih bekleniyor ve "12 Ekim"
 * ile "12.10" aynı şey değil — ikincisi arayüzü değil veritabanını
 * andırıyor.
 *
 * SAAT DİLİMİ: `formatDateTr` zaman dilimi vermiyor, yani sunucunun
 * diliminde biçimlendiriyor. Vercel'de sunucu UTC; Türkiye UTC+3.
 * Gece yarısından sonra yayınlanan bir yazı ziyaretçiye BİR GÜN ÖNCE
 * yayınlanmış görünürdü. Takvim mantığının tek dilim kaynağı
 * lib/homework-status.ts'teki APP_TIME_ZONE ve burada da o kullanılıyor.
 * ============================================================
 */
export function formatLongDateTr(value: string | Date | null | undefined): string {
  if (!value) return '—'
  const d = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleDateString('tr-TR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: APP_TIME_ZONE,
  })
}

/**
 * `5 dk önce`, `2 gün önce`, `az önce`.
 *
 * ============================================================
 * NEDEN GÖRECELİ
 *
 * Yönetim panelinde sorulan soru "bu müşteri ne zaman giriş yaptı"
 * değil, "bu müşteri ürünü HÂLÂ kullanıyor mu". Ham tarih bu soruyu
 * okuyucunun kafasında çıkarma işlemine dönüştürüyordu.
 *
 * BİR AYDAN ESKİSİ TARİHE DÖNER: "47 gün önce" kimsenin kafasında bir
 * şeye karşılık gelmiyor; o noktada takvim tarihi daha okunur.
 * ============================================================
 */
export function formatRelativeTr(value: string | Date | null | undefined): string {
  if (!value) return '—'
  const d = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(d.getTime())) return '—'

  const seconds = Math.floor((Date.now() - d.getTime()) / 1000)

  // Gelecek tarih (saat kayması ya da bozuk veri): tarihe düş, "-3 dk
  // önce" gibi bir şey basma.
  if (seconds < 0) return formatDateTr(d)

  if (seconds < 60) return 'az önce'

  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes} dk önce`

  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} saat önce`

  const days = Math.floor(hours / 24)
  if (days === 1) return 'dün'
  if (days < 30) return `${days} gün önce`

  return formatDateTr(d)
}

const percentTr = new Intl.NumberFormat('tr-TR', { style: 'percent', maximumFractionDigits: 1 })

/** `%66`, `%33,3` — 0–100 arası değer alır, oran değil. */
export function formatPercent(value: number): string {
  return percentTr.format(value / 100)
}

// ₺ işareti sayıya bölünmez boşlukla bağlı: dar sütunda tek başına alt satıra
// düşüyordu ("4.000,00" altında "₺").
const LIRA = '\u00a0₺'

/** Kuruşu kullanıcıya gösterilecek biçime çevirir: 49900 -> "499,00 ₺". */
export function formatKurus(kurus: number): string {
  return `${(kurus / 100).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}${LIRA}`
}

/** Ondalıksız kısa biçim (kartlar, büyük tutarlar): 1234500 -> "12.345 ₺". */
export function formatKurusShort(kurus: number): string {
  return `${Math.round(kurus / 100).toLocaleString('tr-TR')}${LIRA}`
}

/** Tam liraysa kuruşsuz ("1.600 ₺"), değilse kuruşlu. */
export function formatMoney(kurus: number): string {
  return kurus % 100 === 0 ? formatKurusShort(kurus) : formatKurus(kurus)
}

const SUFFIX: Record<string, string> = { a: 'ın', ı: 'ın', e: 'in', i: 'in', o: 'un', u: 'un', ö: 'ün', ü: 'ün' }

/** "Ada" → "Ada’nın", "Umut" → "Umut’un". */
export function possessive(name: string): string {
  const vowels = name.toLocaleLowerCase('tr').match(/[aıeiouöü]/g)
  const suffix = SUFFIX[vowels?.at(-1) ?? 'e']
  return `${name}’${/[aıeiouöü]$/.test(name.toLocaleLowerCase('tr')) ? 'n' : ''}${suffix}`
}

/** "12 Ocak": yılı belli olan dar yerlerde (YYYY-MM-DD alır). */
export function formatDayMonthTr(date: string): string {
  return new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`))
}
