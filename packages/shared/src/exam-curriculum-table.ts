import type { CurriculumNode } from './curriculum-catalog'
import { examScore, group, metrics, type AssignmentInput, type CompletionInput, type Metrics, type ScoreInput } from './exam-metrics'

// MÜFREDAT SONUÇ TABLOSU (Müfredat Mantığı · "emeği sınavın yanına koymak").
//
// Satırlar resmî müfredattan: tema → öğrenme çıktısı → kitap bölümü
// (kitabın kendi adıyla). Temaya bağlı ama çıktısız bölümler (karma,
// tekrar) temanın altında ayrı durur. Sütunlar konu tablosuyla aynı
// sayım kurallarıyla (exam-metrics): kitapta → ödev verilen → sınava
// kadar çözülen → sınav.
//
// SONUÇ GELDİĞİ DÜZEYDE OKUNUR:
//   * level 'outcome': en az bir soru bir çıktıya bağlı (OYSS dökümü).
//     Puan her çıktının kendi satırında; bağlanmamış sorular ayrı satır.
//   * level 'theme': döküm yok ya da bağlanmadı. Puan yalnız toplamda;
//     çıktı satırlarında sınav sütunu boş kalır.
// İZ YORUM YAPMAZ: yalnız sayılar.

export interface CurriculumTableSection {
  id: string
  bookTitle: string
  title: string
  pageStart: number | null
  pageEnd: number | null
  unitLabel: string
  unitIds: string[]
  /** Etkin bağ (miras dahil; curriculum-coverage.effectiveNode). */
  node: CurriculumNode
}

export interface CurriculumQuestionInput extends ScoreInput {
  outcomeId: string | null
}

type Score = { got: number | null; max: number } | null

export interface CurriculumSectionRow extends Metrics {
  id: string
  bookTitle: string
  title: string
  pageStart: number | null
  pageEnd: number | null
  unitLabel: string
}

export interface OutcomeRow extends Metrics {
  id: string
  code: string
  text: string | null
  exam: Score
  sections: CurriculumSectionRow[]
}

export interface ThemeRow extends Metrics {
  id: string
  ord: number
  name: string
  hours: number | null
  exam: Score
  outcomes: OutcomeRow[]
  /** Temaya bağlı, çıktısız bölümler (karma / tekrar). */
  themeSections: CurriculumSectionRow[]
}

export interface CurriculumTable {
  level: 'outcome' | 'theme'
  themes: ThemeRow[]
  /** Bir çıktıya bağlanmamış soruların puanı (yalnız 'outcome' düzeyinde, varsa). */
  unmatched: Score
  total: Metrics & { exam: Score }
}

export function buildCurriculumTable(input: {
  examDate: string
  themes: { id: string; ord: number; name: string; hours: number | null }[]
  outcomes: { id: string; themeId: string; code: string; text: string | null; ord: number }[]
  sections: CurriculumTableSection[]
  assignments: AssignmentInput[]
  completions: CompletionInput[]
  questions: CurriculumQuestionInput[]
}): CurriculumTable {
  const { examDate } = input
  const byUnitAssign = group(input.assignments, a => a.unitId)
  const byUnitDone = group(input.completions, c => c.unitId)
  const m = (units: Iterable<string>) => metrics(new Set(units), examDate, byUnitAssign, byUnitDone)
  const sectionRow = (s: CurriculumTableSection): CurriculumSectionRow => ({
    id: s.id,
    bookTitle: s.bookTitle,
    title: s.title,
    pageStart: s.pageStart,
    pageEnd: s.pageEnd,
    unitLabel: s.unitLabel,
    ...m(s.unitIds),
  })

  const level: CurriculumTable['level'] = input.questions.some(q => q.outcomeId) ? 'outcome' : 'theme'
  const qByOutcome = group(
    input.questions.filter(q => q.outcomeId),
    q => q.outcomeId as string
  )
  const themeIds = new Set(input.themes.map(t => t.id))
  const sections = input.sections.filter(s => themeIds.has(s.node.themeId))

  const themes: ThemeRow[] = [...input.themes]
    .sort((a, b) => a.ord - b.ord)
    .map(t => {
      const tSections = sections.filter(s => s.node.themeId === t.id)
      const outcomes = input.outcomes
        .filter(o => o.themeId === t.id)
        .sort((a, b) => a.ord - b.ord)
        .map(o => {
          const os = tSections.filter(s => s.node.outcomeId === o.id)
          return {
            id: o.id,
            code: o.code,
            text: o.text,
            ...m(os.flatMap(s => s.unitIds)),
            exam: level === 'outcome' ? examScore(qByOutcome.get(o.id) ?? []) : null,
            sections: os.map(sectionRow),
          }
        })
      const themeQuestions = outcomes.flatMap(o => qByOutcome.get(o.id) ?? [])
      return {
        id: t.id,
        ord: t.ord,
        name: t.name,
        hours: t.hours,
        ...m(tSections.flatMap(s => s.unitIds)),
        exam: level === 'outcome' ? examScore(themeQuestions) : null,
        outcomes,
        themeSections: tSections.filter(s => !s.node.outcomeId).map(sectionRow),
      }
    })

  const known = new Set(input.outcomes.map(o => o.id))
  const unmatchedQ = input.questions.filter(q => !q.outcomeId || !known.has(q.outcomeId))
  return {
    level,
    themes,
    unmatched: level === 'outcome' && unmatchedQ.length ? examScore(unmatchedQ) : null,
    total: { ...m(sections.flatMap(s => s.unitIds)), exam: examScore(input.questions) },
  }
}
