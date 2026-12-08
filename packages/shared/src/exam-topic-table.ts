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
// Saf fonksiyon: web ve ileride mobil aynı hesabı kullanır. Sayım
// kuralları exam-metrics.ts'te (müfredat tablosuyla ortak).

import { examScore, group, metrics, type AssignmentInput, type CompletionInput, type Metrics, type ScoreInput } from './exam-metrics'

export type { AssignmentInput, CompletionInput, Metrics } from './exam-metrics'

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

export interface QuestionInput extends ScoreInput {
  topicId: string | null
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
