// ORTAK İŞ ÖZETİ (docs/web-ux-plan.md §2.0): öğretmen, öğrenci ve veli aynı
// ödeve bakınca aynı cümleyi okur.
//
//   "24 sayfanın 5'i gönderildi, onay bekliyor. 19 sayfa gecikti."
//
// Önceden her ekran kendi sayısını seçiyordu: öğrencinin gönderdiği ama
// öğretmenin henüz bakmadığı iş veliye "0/24 tamamlandı" diye görünüyordu.
// Web ve mobil sayıyı da cümleyi de buradan alır.

import { isOverdue } from './homework-status'
import { unitLabel, type UnitMode } from './unit-labels'

export interface WorkItem {
  status: string | null | undefined
  dueDate: string | null | undefined
  trackingMode?: string | null
}

export interface WorkSummary {
  /** İptal edilenler dışında verilen iş. */
  total: number
  /** Öğretmenin onayladığı. */
  approved: number
  /** Öğrencinin gönderdiği, onay bekleyen. */
  submitted: number
  /** Teslim günü geçmiş, gönderilmemiş. */
  overdue: number
  /** Gönderilmemiş ama süresi geçmemiş. */
  upcoming: number
  /** Takip birimi; karışıksa null ("çalışma"). */
  unit: UnitMode
  /** Tamamlanma yalnız onaylananı sayar. */
  approvedPercent: number
  /** Çubukta açık tonla gösterilen pay. */
  submittedPercent: number
}

export function summarizeWork(items: readonly WorkItem[], today?: Date): WorkSummary {
  const counted = items.filter(i => i.status !== 'cancelled')
  const total = counted.length
  const approved = counted.filter(i => i.status === 'completed').length
  const submitted = counted.filter(i => i.status === 'pending_approval').length
  const overdue = counted.filter(i => i.status === 'pending' && isOverdue(i.dueDate, today)).length
  const units = new Set(counted.map(i => i.trackingMode ?? 'test'))
  const approvedPercent = total === 0 ? 0 : Math.round((approved / total) * 100)
  return {
    total,
    approved,
    submitted,
    overdue,
    upcoming: total - approved - submitted - overdue,
    unit: units.size === 1 ? [...units][0] : null,
    approvedPercent,
    submittedPercent: total === 0 ? 0 : Math.min(100 - approvedPercent, Math.round((submitted / total) * 100)),
  }
}

/** Ödevin sorgu satırı; Supabase tekil ilişkiyi dizi de döndürebilir. */
export interface WorkBatch {
  due_date: string | null
  homework_items?: { status: string; books?: { tracking_mode: string | null } | { tracking_mode: string | null }[] | null }[] | null
}

/** Bir ödevin özeti: teslim günü ödevde, takip birimi kitapta durur. */
export function summarizeBatch(batch: WorkBatch, today?: Date): WorkSummary {
  return summarizeWork(
    (batch.homework_items ?? []).map(i => ({
      status: i.status,
      dueDate: batch.due_date,
      trackingMode: (Array.isArray(i.books) ? i.books[0] : i.books)?.tracking_mode,
    })),
    today
  )
}

// "çalışma": birimi karışık ya da bilinmeyen iş.
const UNIT_FORMS: Record<string, { of: string; its: string; to: string }> = {
  test: { of: 'testin', its: 'testi', to: 'teste' },
  sayfa: { of: 'sayfanın', its: 'sayfası', to: 'sayfaya' },
  bölüm: { of: 'bölümün', its: 'bölümü', to: 'bölüme' },
  adım: { of: 'adımın', its: 'adımı', to: 'adıma' },
  deneme: { of: 'denemenin', its: 'denemesi', to: 'denemeye' },
  çalışma: { of: 'çalışmanın', its: 'çalışması', to: 'çalışmaya' },
}

const unitName = (unit: UnitMode) => (unit ? unitLabel(unit) : 'çalışma')

// Ek, sayının okunuşundaki son sözcüğe uyar: beş-i, altı-sı, otuz-u, yüz-ü.
const ONES = ['', 'i', 'si', 'ü', 'ü', 'i', 'sı', 'si', 'i', 'u']
const TENS = ['', 'u', 'si', 'u', 'ı', 'si', 'ı', 'i', 'i', 'ı']

/** "5'i", "19'u", "1.000'i" */
export function countWithSuffix(n: number): string {
  const suffix = n === 0 ? 'ı' : n % 10 ? ONES[n % 10] : n % 100 ? TENS[(n % 100) / 10] : n % 1000 ? 'ü' : 'i'
  return `${n.toLocaleString('tr-TR')}'${suffix}`
}

/** "12 çalışmanın 9'unu bitirdi": iyelik ekinin üstüne belirtme eki. */
export function countAsObject(n: number): string {
  const share = countWithSuffix(n)
  return `${share}n${share.at(-1)}`
}

/** Üç rolün ortak cümlesi. Verilmiş iş yoksa null. */
export function workSentence(s: WorkSummary): string | null {
  if (s.total === 0) return null
  const unit = unitName(s.unit)
  const ofTotal = `${s.total.toLocaleString('tr-TR')} ${UNIT_FORMS[unit].of}`

  const all: [number, string][] = [
    [s.approved, 'tamamlandı'],
    [s.submitted, 'gönderildi, onay bekliyor'],
    [s.overdue, 'gecikti'],
    [s.upcoming, 'yapılacak'],
  ]
  const done = all.slice(0, 2).filter(([n]) => n > 0)
  const rest = all.slice(2).filter(([n]) => n > 0)

  if (done.length + rest.length === 1) {
    const [[, what]] = [...done, ...rest]
    return s.total === 1 || s.upcoming === s.total
      ? `${s.total.toLocaleString('tr-TR')} ${unit} ${what}.`
      : `${ofTotal} hepsi ${what}.`
  }

  const share = (part: [number, string][]) => part.map(([n, what]) => `${countWithSuffix(n)} ${what}`).join(', ')
  if (done.length === 0) return `${ofTotal} ${share(rest)}.`
  const remaining = rest.map(([n, what]) => `${n.toLocaleString('tr-TR')} ${unit} ${what}`).join(', ')
  return `${ofTotal} ${share(done)}.${remaining && ` ${remaining}.`}`
}

/** "Biyoloji ödevinin 19 sayfası 4 gündür gecikiyor." */
export function overdueSentence(o: { name: string; count: number; unit: UnitMode; days: number }): string {
  return `${o.name} ödevinin ${o.count.toLocaleString('tr-TR')} ${UNIT_FORMS[unitName(o.unit)].its} ${o.days} gündür gecikiyor.`
}

/** "Şu sayfaya kadar" */
export const upToLabel = (unit: UnitMode) => `Şu ${UNIT_FORMS[unitName(unit)].to} kadar`
