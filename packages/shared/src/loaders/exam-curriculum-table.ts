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

  const [secRes, mapRes, rangeRes] = await Promise.all([
    db
      .from('book_sections')
      .select('id, parent_section_id, title, page_start, page_end, book_id, books(title, tracking_mode)')
      .in('book_id', bookIds)
      .eq('status', 'active'),
    db.from('book_section_curriculum').select('section_id, theme_id, outcome_id').in('book_id', bookIds),
    // Sayfa aralığı bağları (190). Tablo yoksa yok sayılır.
    db.from('book_page_curriculum').select('id, book_id, page_start, page_end, theme_id, outcome_id').in('book_id', bookIds),
  ])
  if (secRes.error) throw secRes.error
  if (mapRes.error) throw mapRes.error
  type Sec = { id: string; parent_section_id: string | null; title: string; page_start: number | null; page_end: number | null; book_id: string; books: Nested<{ title: string; tracking_mode: string | null }> }
  const secRows = (secRes.data ?? []) as Sec[]
  const secById = new Map(secRows.map(s => [s.id, s]))
  const byId = new Map(secRows.map(s => [s.id, { id: s.id, parentId: s.parent_section_id }]))
  const mappings = new Map<string, CurriculumNode>(
    ((mapRes.data ?? []) as { section_id: string; theme_id: string; outcome_id: string | null }[]).map(m => [
      m.section_id,
      { themeId: m.theme_id, outcomeId: m.outcome_id },
    ])
  )
  type RangeRow = { id: string; book_id: string; page_start: number; page_end: number; theme_id: string; outcome_id: string | null }
  const rangesByBook = new Map<string, RangeRow[]>()
  for (const r of rangeRes.error ? [] : ((rangeRes.data ?? []) as RangeRow[])) {
    rangesByBook.set(r.book_id, [...(rangesByBook.get(r.book_id) ?? []), r])
  }

  // 2) Aday bölümler: bölüm bağı sınav temasında olanlar ve sayfa aralığı
  //    tanımlı kitapların bütün bölümleri (aralık bölümden bağımsız).
  const candidate = secRows.filter(s => {
    if (rangesByBook.has(s.book_id)) return true
    const node = effectiveNode(s.id, byId, mappings)
    return !!node && themeIds.has(node.themeId)
  })
  if (candidate.length === 0) return buildCurriculumTable(empty)

  // 3) Birimler (sayfa numarasıyla): her birimin bağı nodeForUnit kuralıyla.
  const tests = await fetchAllRows<{ id: string; section_id: string; page_start: number | null }>((from, to) =>
    db
      .from('book_tests')
      .select('id, section_id, page_start')
      .in('section_id', candidate.map(s => s.id))
      .neq('status', 'archived')
      .order('id')
      .range(from, to)
  )
  if (tests.error) throw new Error(tests.error.message)

  const entries = new Map<string, CurriculumTableSection>()
  const keyOf = (n: CurriculumNode) => `${n.themeId}:${n.outcomeId ?? ''}`
  // Bölüm içindeki bağ dağılımı: çoğunluktan farklı aralık işaretlenir.
  const perSection = new Map<string, Map<string, number>>()
  const rangeEntrySection = new Map<string, { sectionId: string; nodeKey: string }>()
  const unitSet = new Set<string>()
  for (const t of tests.data) {
    const s = secById.get(t.section_id)
    if (!s) continue
    const book = one(s.books)
    const hit =
      t.page_start === null ? undefined : (rangesByBook.get(s.book_id) ?? []).find(r => t.page_start! >= r.page_start && t.page_start! <= r.page_end)
    const node: CurriculumNode | null = hit ? { themeId: hit.theme_id, outcomeId: hit.outcome_id } : effectiveNode(s.id, byId, mappings)
    if (!node) continue
    const dist = perSection.get(s.id) ?? new Map<string, number>()
    dist.set(keyOf(node), (dist.get(keyOf(node)) ?? 0) + 1)
    perSection.set(s.id, dist)
    if (!themeIds.has(node.themeId)) continue
    const key = hit ? `r:${hit.id}:${s.id}` : s.id
    let e = entries.get(key)
    if (!e) {
      e = {
        id: key,
        bookTitle: book?.title ?? 'Kitap',
        title: hit ? `${s.title} · sf. ${hit.page_start}–${hit.page_end}` : s.title,
        pageStart: hit ? Math.max(hit.page_start, s.page_start ?? hit.page_start) : s.page_start,
        pageEnd: hit ? Math.min(hit.page_end, s.page_end ?? hit.page_end) : s.page_end,
        unitLabel: unitLabel(book?.tracking_mode ?? null),
        unitIds: [],
        node,
        // Bölüm bağıyla gelen alt aralık: üst bölümden farklıysa işaretli.
        flagged: hit
          ? false
          : (() => {
              if (!s.parent_section_id || !mappings.has(s.id)) return false
              const parent = mappings.get(s.parent_section_id)
              return !!parent && (parent.themeId !== node.themeId || parent.outcomeId !== node.outcomeId)
            })(),
      }
      entries.set(key, e)
      if (hit) rangeEntrySection.set(key, { sectionId: s.id, nodeKey: keyOf(node) })
    }
    e.unitIds.push(t.id)
    unitSet.add(t.id)
  }
  // Sayfa aralığı girişi, bölümünün çoğunluğundan farklı bir bağdaysa
  // işaretlenir (belgedeki turuncu kutu: trigonometri bölümünde sf. 22-27).
  for (const [key, info] of rangeEntrySection) {
    const dist = perSection.get(info.sectionId)
    if (!dist || dist.size < 2) continue
    const top = [...dist].sort((a, b) => b[1] - a[1])[0][0]
    if (top !== info.nodeKey) entries.get(key)!.flagged = true
  }
  if (entries.size === 0) return buildCurriculumTable(empty)

  // 4) Ödev ve onaylar.
  const { assignments, completions } = await loadUnitEvents(db, workspaceId, studentId, unitSet)
  return buildCurriculumTable({
    ...empty,
    sections: [...entries.values()].filter(s => s.unitIds.length > 0),
    assignments,
    completions,
  })
}
