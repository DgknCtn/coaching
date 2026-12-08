import type { SupabaseClient } from '@supabase/supabase-js'
import { fetchAllRows } from '../fetch-all'
import { unitLabel } from '../unit-labels'
import type { CurriculumNode, CurriculumTheme } from '../curriculum-catalog'
import { effectiveNode } from '../curriculum-coverage'
import { buildCurriculumTable, type CurriculumTable, type CurriculumTableSection } from '../exam-curriculum-table'
import type { StudentExam } from './student-exams'
import { loadUnitEvents } from './unit-events'

// MÜFREDAT SONUÇ TABLOSU YÜKLEYİCİSİ (188). Sınavın temaları yoksa null:
// sayfa bugünkü konu tablosunu gösterir. Satırlar katalogdan, bölümler
// öğrenciye atanmış kitaplardan (kitabın kendi adıyla), sayımlar ödev ve
// onay kayıtlarından. Hesap exam-curriculum-table.ts'te (saf).

type Nested<T> = T | T[] | null
const one = <T,>(v: Nested<T>): T | null => (Array.isArray(v) ? (v[0] ?? null) : v)

export async function loadExamCurriculumTable(
  db: SupabaseClient,
  workspaceId: string,
  studentId: string,
  exam: Pick<StudentExam, 'examDate' | 'themeIds' | 'questions'>,
  catalogThemes: CurriculumTheme[]
): Promise<CurriculumTable | null> {
  const themeIds = new Set(exam.themeIds ?? [])
  const themes = catalogThemes.filter(t => themeIds.has(t.id))
  if (themes.length === 0) return null
  const outcomes = themes.flatMap(t => t.outcomes.map(o => ({ id: o.id, themeId: t.id, code: o.code, text: o.text, ord: o.ord })))
  const questions = exam.questions.map(q => ({ outcomeId: q.outcomeId ?? null, points: q.points, maxPoints: q.maxPoints }))
  const empty = { examDate: exam.examDate, themes, outcomes, sections: [], assignments: [], completions: [], questions }

  // 1) Öğrenciye atanmış kitaplar ve bölümleri.
  const { data: assignRows } = await db
    .from('student_book_assignments')
    .select('book_id')
    .eq('workspace_id', workspaceId)
    .eq('student_id', studentId)
  const bookIds = [...new Set(((assignRows ?? []) as { book_id: string }[]).map(r => r.book_id))]
  if (bookIds.length === 0) return buildCurriculumTable(empty)

  const [secRes, mapRes] = await Promise.all([
    db
      .from('book_sections')
      .select('id, parent_section_id, title, page_start, page_end, book_id, books(title, tracking_mode)')
      .in('book_id', bookIds)
      .eq('status', 'active'),
    db.from('book_section_curriculum').select('section_id, theme_id, outcome_id').in('book_id', bookIds),
  ])
  if (secRes.error) throw secRes.error
  if (mapRes.error) throw mapRes.error
  type Sec = { id: string; parent_section_id: string | null; title: string; page_start: number | null; page_end: number | null; book_id: string; books: Nested<{ title: string; tracking_mode: string | null }> }
  const secRows = (secRes.data ?? []) as Sec[]
  const byId = new Map(secRows.map(s => [s.id, { id: s.id, parentId: s.parent_section_id }]))
  const mappings = new Map<string, CurriculumNode>(
    ((mapRes.data ?? []) as { section_id: string; theme_id: string; outcome_id: string | null }[]).map(m => [
      m.section_id,
      { themeId: m.theme_id, outcomeId: m.outcome_id },
    ])
  )

  // 2) Sınav temalarına düşen bölümler (miras dahil).
  const sections = new Map<string, CurriculumTableSection>()
  for (const s of secRows) {
    const node = effectiveNode(s.id, byId, mappings)
    if (!node || !themeIds.has(node.themeId)) continue
    const book = one(s.books)
    sections.set(s.id, {
      id: s.id,
      bookTitle: book?.title ?? 'Kitap',
      title: s.title,
      pageStart: s.page_start,
      pageEnd: s.page_end,
      unitLabel: unitLabel(book?.tracking_mode ?? null),
      unitIds: [],
      node,
      // Üst bölümünün bağından farklı bir düğüme ayrılmış alt aralık.
      flagged: (() => {
        if (!s.parent_section_id || !mappings.has(s.id)) return false
        const parent = mappings.get(s.parent_section_id)
        return !!parent && (parent.themeId !== node.themeId || parent.outcomeId !== node.outcomeId)
      })(),
    })
  }
  if (sections.size === 0) return buildCurriculumTable(empty)

  // 3) Birimler: her birim kendi (yaprak) bölümünde.
  const tests = await fetchAllRows<{ id: string; section_id: string }>((from, to) =>
    db
      .from('book_tests')
      .select('id, section_id')
      .in('section_id', [...sections.keys()])
      .neq('status', 'archived')
      .order('id')
      .range(from, to)
  )
  if (tests.error) throw new Error(tests.error.message)
  const unitSet = new Set<string>()
  for (const t of tests.data) {
    sections.get(t.section_id)?.unitIds.push(t.id)
    unitSet.add(t.id)
  }

  // 4) Ödev ve onaylar.
  const { assignments, completions } = await loadUnitEvents(db, workspaceId, studentId, unitSet)
  return buildCurriculumTable({
    ...empty,
    sections: [...sections.values()].filter(s => s.unitIds.length > 0),
    assignments,
    completions,
  })
}
