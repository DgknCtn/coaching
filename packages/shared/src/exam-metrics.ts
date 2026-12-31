// SINAV TABLOSU METRİKLERİ — yazılı hazırlığı (exam-prep) ve müfredat
// tablosu (exam-curriculum-table) aynı sayım kurallarını kullanır:
// olay tarihi esas, birim bir kez sayılır, boş sıfır değildir.

export interface AssignmentInput {
  unitId: string
  batchId: string
  /** Ödevin verildiği gün (YYYY-MM-DD, Europe/Istanbul). */
  date: string
  /**
   * Aktif yükten çıkarılan kalem (Revize 5.0): öğrenciye VERİLMİŞ sayılır,
   * yoksa yapılmayan iş hesaptan düşüp oran yüksek görünüyordu. Tekrar ve
   * ödev sayılarına girmez: çıkarıp yeniden vermek aynı iştir.
   */
  released?: boolean
  /** Şu an öğrencinin üstünde: yapılacak ya da onay bekliyor. */
  open?: boolean
}

export interface CompletionInput {
  unitId: string
  /** Çözüldüğü gün: öğrencinin çalışma günü, yoksa onay günü. */
  date: string
}

export interface ScoreInput {
  points: number | null
  maxPoints: number
}

export interface Metrics {
  bookUnits: number
  assigned: number
  assignedAfter: number
  /** Sınava kadar verilen ödev kalemi sayısı (tekrarlar dahil). */
  assignedTimes: number
  /** Sınava kadar birden çok kez verilen birim sayısı. */
  repeatedUnits: number
  /** Sınava kadar bu birimlerin verildiği farklı ödev sayısı. */
  assignedBatches: number
  /** Sınava kadar birimin verildiği ödevler (tarih sırasıyla, gün başına bir). */
  assignmentDates: string[]
  completed: number
  completedAfter: number
  /** Verilen birimlerden sınava kadar çözülen. */
  assignedDone: number
  /** Şu an ödevde olan birim. */
  openNow: number
  /** completed / assigned; hiç verilmediyse null. */
  rate: number | null
}

export function metrics(
  units: ReadonlySet<string>,
  examDate: string,
  byUnitAssign: Map<string, AssignmentInput[]>,
  byUnitDone: Map<string, CompletionInput[]>
): Metrics {
  let assigned = 0
  let assignedAfter = 0
  let assignedTimes = 0
  let repeatedUnits = 0
  let completed = 0
  let completedAfter = 0
  let assignedDone = 0
  let openNow = 0
  const dates = new Set<string>()
  const batches = new Set<string>()
  for (const u of units) {
    const a = byUnitAssign.get(u) ?? []
    const before = a.filter(x => x.date <= examDate)
    if (before.length) {
      assigned++
      const kept = before.filter(x => !x.released)
      assignedTimes += kept.length
      if (new Set(kept.map(x => x.batchId)).size > 1) repeatedUnits++
      for (const x of kept) {
        dates.add(x.date)
        batches.add(x.batchId)
      }
    } else if (a.length) {
      assignedAfter++
    }
    const d = byUnitDone.get(u) ?? []
    if (a.some(x => x.open)) openNow++
    if (d.some(x => x.date <= examDate)) {
      completed++
      if (before.length) assignedDone++
    } else if (d.length) completedAfter++
  }
  return {
    bookUnits: units.size,
    assigned,
    assignedAfter,
    assignedTimes,
    repeatedUnits,
    assignedBatches: batches.size,
    assignmentDates: [...dates].sort(),
    completed,
    completedAfter,
    assignedDone,
    openNow,
    rate: assigned === 0 ? null : completed / assigned,
  }
}

export function examScore(questions: readonly ScoreInput[]): { got: number | null; max: number } | null {
  if (questions.length === 0) return null
  const max = questions.reduce((s, q) => s + q.maxPoints, 0)
  const got = questions.some(q => q.points === null) ? null : questions.reduce((s, q) => s + (q.points ?? 0), 0)
  return { got, max }
}

export function group<T, K>(items: readonly T[], key: (t: T) => K): Map<K, T[]> {
  const m = new Map<K, T[]>()
  for (const it of items) m.set(key(it), [...(m.get(key(it)) ?? []), it])
  return m
}
