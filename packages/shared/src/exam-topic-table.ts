// KONU TABLOSU — önce emek, en sonda sonuç (İz Revize 3.0 · Ekran 4).
//
// Satır: öğrencinin müfredat konusu. Altında o konuya eşli kitap
// bölümleri (öğrenciye atanmış bütün kitaplardan). Sütun sırası sabit:
//
//   kitapta → ödev verilen → kaç kez → sınava kadar çözülen → yapılma → sınav
//
// SAYIM KURALLARI (sayfadaki "Kurallar"):
//   * Olay tarihi esastır: sınavdan SONRA verilen ya da çözülen birim
//     "sınava kadar" sayılmaz; hücrenin altında "+N" olarak ayrı durur.
//   * Birim bir kez sayılır: aynı sayfa dört ödevde verilse de "verilen"e
//     bir kez girer; tekrarı "kaç kez" gösterir.
//   * Boş, sıfır değildir: hiç ödev verilmemişse yapılma oranı yoktur
//     (null → "—"), %0 değildir.
//   * Sonuç bir kanıttır, hüküm değildir: burada yorum üretilmez.
//
// Saf fonksiyon: web ve ileride mobil aynı hesabı kullanır.

export interface TableSectionInput {
  id: string
  bookTitle: string
  title: string
  pageStart: number | null
  pageEnd: number | null
  /** Bölümün eşli olduğu konular (birden fazlaysa sayfalar her birinde görünür). */
  topicIds: string[]
  /** Bölümdeki birimler (book_tests kimlikleri; sayfa kitabında her sayfa bir birim). */
  unitIds: string[]
  /** "sayfa" | "test" … (unit-labels) */
  unitLabel: string
}

export interface TableTopicInput {
  id: string
  name: string
  planStart: string | null
  planEnd: string | null
  inScope: boolean
}

export interface AssignmentInput {
  unitId: string
  batchId: string
  /** Ödevin verildiği gün (YYYY-MM-DD, Europe/Istanbul). */
  date: string
}

export interface CompletionInput {
  unitId: string
  /** Çözüldüğü gün: öğrencinin çalışma günü, yoksa onay günü. */
  date: string
}

export interface QuestionInput {
  topicId: string | null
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
  /** completed / assigned; hiç verilmediyse null. */
  rate: number | null
}

export interface SectionRow extends Metrics {
  id: string
  bookTitle: string
  title: string
  pageStart: number | null
  pageEnd: number | null
  unitLabel: string
  /** Bölüm başka bir konuya da eşli: sayfaları orada da görünür. */
  sharedWith: number
}

export interface TopicRow extends Metrics {
  id: string
  name: string
  planStart: string | null
  planEnd: string | null
  inScope: boolean
  sections: SectionRow[]
  exam: { got: number | null; max: number } | null
}

export interface TopicTable {
  topics: TopicRow[]
  /** Yalnız sınav kapsamındaki konular. */
  total: Metrics & { exam: { got: number | null; max: number } | null }
}

function metrics(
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
  const dates = new Set<string>()
  const batches = new Set<string>()
  for (const u of units) {
    const a = byUnitAssign.get(u) ?? []
    const before = a.filter(x => x.date <= examDate)
    if (before.length) {
      assigned++
      assignedTimes += before.length
      if (new Set(before.map(x => x.batchId)).size > 1) repeatedUnits++
      for (const x of before) {
        dates.add(x.date)
        batches.add(x.batchId)
      }
    } else if (a.length) {
      assignedAfter++
    }
    const d = byUnitDone.get(u) ?? []
    if (d.some(x => x.date <= examDate)) completed++
    else if (d.length) completedAfter++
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
    rate: assigned === 0 ? null : completed / assigned,
  }
}

function examScore(questions: readonly QuestionInput[]): { got: number | null; max: number } | null {
  if (questions.length === 0) return null
  const max = questions.reduce((s, q) => s + q.maxPoints, 0)
  const got = questions.some(q => q.points === null) ? null : questions.reduce((s, q) => s + (q.points ?? 0), 0)
  return { got, max }
}

function group<T, K>(items: readonly T[], key: (t: T) => K): Map<K, T[]> {
  const m = new Map<K, T[]>()
  for (const it of items) m.set(key(it), [...(m.get(key(it)) ?? []), it])
  return m
}

export function buildTopicTable(input: {
  examDate: string
  topics: readonly TableTopicInput[]
  sections: readonly TableSectionInput[]
  assignments: readonly AssignmentInput[]
  completions: readonly CompletionInput[]
  questions: readonly QuestionInput[]
}): TopicTable {
  const { examDate } = input
  const byUnitAssign = group(input.assignments, a => a.unitId)
  const byUnitDone = group(input.completions, c => c.unitId)
  const byTopicQ = group(input.questions, q => q.topicId)

  const topics: TopicRow[] = input.topics.map(t => {
    const secs = input.sections.filter(s => s.topicIds.includes(t.id))
    const sections: SectionRow[] = secs.map(s => ({
      id: s.id,
      bookTitle: s.bookTitle,
      title: s.title,
      pageStart: s.pageStart,
      pageEnd: s.pageEnd,
      unitLabel: s.unitLabel,
      sharedWith: s.topicIds.length - 1,
      ...metrics(new Set(s.unitIds), examDate, byUnitAssign, byUnitDone),
    }))
    const units = new Set(secs.flatMap(s => s.unitIds))
    return {
      id: t.id,
      name: t.name,
      planStart: t.planStart,
      planEnd: t.planEnd,
      inScope: t.inScope,
      sections,
      exam: examScore(byTopicQ.get(t.id) ?? []),
      ...metrics(units, examDate, byUnitAssign, byUnitDone),
    }
  })

  // Toplam: kapsamdaki konuların birimlerinin BİRLEŞİMİ (iki konuya eşli
  // bölümün sayfası toplamda bir kez sayılır). Sınav sütunu tüm döküm.
  const scopeUnits = new Set(
    input.sections.filter(s => s.topicIds.some(id => input.topics.find(t => t.id === id)?.inScope)).flatMap(s => s.unitIds)
  )
  return {
    topics,
    total: { ...metrics(scopeUnits, examDate, byUnitAssign, byUnitDone), exam: examScore(input.questions) },
  }
}
