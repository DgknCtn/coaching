import type { SupabaseClient } from '@supabase/supabase-js'
import { fetchAllRows } from '../fetch-all'
import { localDateString } from '../homework-status'
import { unitLabel } from '../unit-labels'
import { buildTopicTable, type TableSectionInput, type TopicTable } from '../exam-topic-table'
import type { StudentExam } from './student-exams'

// KONU TABLOSU YÜKLEYİCİSİ (İz Revize 3.0 · Ekran 4). Yeni veri girilmez:
// tablo İz'de zaten olan müfredat, eşleme, ödev ve onay kayıtlarından
// oluşur. Hesap exam-topic-table.ts'te (saf).

type Nested<T> = T | T[] | null
const one = <T,>(v: Nested<T>): T | null => (Array.isArray(v) ? (v[0] ?? null) : v)

export async function loadExamTopicTable(
  db: SupabaseClient,
  workspaceId: string,
  studentId: string,
  exam: Pick<StudentExam, 'examDate' | 'scopeId' | 'topicIds' | 'questions'>
): Promise<TopicTable> {
  // 1) Satırlar: öğrencinin bu dersteki müfredat konuları, plan sırasıyla.
  const { data: items, error: itemsError } = await db
    .from('student_curriculum_items')
    .select('topic_id, start_date, end_date, sort_order, topics(name)')
    .eq('workspace_id', workspaceId)
    .eq('student_id', studentId)
    .eq('scope_id', exam.scopeId)
    .order('sort_order')
  if (itemsError) throw itemsError
  const topicMap = new Map<string, { id: string; name: string; planStart: string | null; planEnd: string | null; inScope: boolean }>()
  for (const r of (items ?? []) as Record<string, unknown>[]) {
    const id = r.topic_id as string
    if (topicMap.has(id)) continue
    topicMap.set(id, {
      id,
      name: one(r.topics as Nested<{ name: string }>)?.name ?? 'Konu',
      planStart: (r.start_date as string) ?? null,
      planEnd: (r.end_date as string) ?? null,
      inScope: exam.topicIds.includes(id),
    })
  }
  // Kapsamda olup müfredatta olmayan konu da satır olur (öğretmen eklediyse).
  const missing = exam.topicIds.filter(id => !topicMap.has(id))
  if (missing.length) {
    const { data } = await db.from('topics').select('id, name').in('id', missing)
    for (const t of (data ?? []) as { id: string; name: string }[]) {
      topicMap.set(t.id, { id: t.id, name: t.name, planStart: null, planEnd: null, inScope: true })
    }
  }
  const topicIds = [...topicMap.keys()]
  const empty = { topics: [...topicMap.values()], sections: [], assignments: [], completions: [], questions: exam.questions }
  if (topicIds.length === 0) return buildTopicTable({ examDate: exam.examDate, ...empty })

  // 2) Öğrenciye atanmış kitaplar.
  const { data: assignRows } = await db
    .from('student_book_assignments')
    .select('book_id')
    .eq('workspace_id', workspaceId)
    .eq('student_id', studentId)
  const bookIds = new Set(((assignRows ?? []) as { book_id: string }[]).map(r => r.book_id))
  if (bookIds.size === 0) return buildTopicTable({ examDate: exam.examDate, ...empty })

  // 3) Konulara eşli bölümler (yalnız atanmış kitaplardan) ve alt bölümleri.
  const { data: maps, error: mapError } = await db
    .from('book_section_topics')
    .select('topic_id, book_sections(id, title, book_id, page_start, page_end, books(title, tracking_mode))')
    .eq('workspace_id', workspaceId)
    .in('topic_id', topicIds)
  if (mapError) throw mapError
  type Sec = { id: string; title: string; book_id: string; page_start: number | null; page_end: number | null; books: Nested<{ title: string; tracking_mode: string | null }> }
  const sections = new Map<string, TableSectionInput & { bookId: string }>()
  for (const m of (maps ?? []) as { topic_id: string; book_sections: Nested<Sec> }[]) {
    const s = one(m.book_sections)
    if (!s || !bookIds.has(s.book_id)) continue
    const book = one(s.books)
    const cur = sections.get(s.id)
    if (cur) {
      if (!cur.topicIds.includes(m.topic_id)) cur.topicIds.push(m.topic_id)
      continue
    }
    sections.set(s.id, {
      id: s.id,
      bookId: s.book_id,
      bookTitle: book?.title ?? 'Kitap',
      title: s.title,
      pageStart: s.page_start,
      pageEnd: s.page_end,
      topicIds: [m.topic_id],
      unitIds: [],
      unitLabel: unitLabel(book?.tracking_mode ?? null),
    })
  }
  // Konuları başka bir konuya da eşli bölümler: tüm eşlemeleri say.
  if (sections.size) {
    const { data: all } = await db.from('book_section_topics').select('section_id, topic_id').in('section_id', [...sections.keys()])
    for (const r of (all ?? []) as { section_id: string; topic_id: string }[]) {
      const s = sections.get(r.section_id)
      if (s && !s.topicIds.includes(r.topic_id)) s.topicIds.push(r.topic_id)
    }
  }
  if (sections.size === 0) return buildTopicTable({ examDate: exam.examDate, ...empty })

  // Birimler: eşli bölümün kendi birimleri ve (kapsayıcıysa) alt bölümlerinin.
  const secIds = [...sections.keys()]
  const { data: kids } = await db.from('book_sections').select('id, parent_section_id').in('parent_section_id', secIds)
  const ownerOf = new Map<string, string>(secIds.map(id => [id, id]))
  for (const k of (kids ?? []) as { id: string; parent_section_id: string }[]) ownerOf.set(k.id, k.parent_section_id)
  const tests = await fetchAllRows<{ id: string; section_id: string }>((from, to) =>
    db
      .from('book_tests')
      .select('id, section_id')
      .in('section_id', [...ownerOf.keys()])
      .neq('status', 'archived')
      .order('id')
      .range(from, to)
  )
  if (tests.error) throw new Error(tests.error.message)
  const unitSet = new Set<string>()
  for (const t of tests.data) {
    const owner = ownerOf.get(t.section_id)
    if (!owner) continue
    sections.get(owner)!.unitIds.push(t.id)
    unitSet.add(t.id)
  }

  // 4) Ödevler ve onaylar (öğrencinin bütün kayıtları; birime göre süzülür).
  const [hw, done] = await Promise.all([
    fetchAllRows<{ id: string; book_test_id: string | null; status: string; homework_batch_id: string; homework_batches: Nested<{ created_at: string; student_id: string }> }>(
      (from, to) =>
        db
          .from('homework_items')
          .select('id, book_test_id, status, homework_batch_id, homework_batches!inner(created_at, student_id)')
          .eq('workspace_id', workspaceId)
          .eq('homework_batches.student_id', studentId)
          .order('id')
          .range(from, to)
    ),
    fetchAllRows<{ book_test_id: string; studied_on: string | null; completed_at: string }>((from, to) =>
      db
        .from('test_completions')
        .select('book_test_id, studied_on, completed_at')
        .eq('workspace_id', workspaceId)
        .eq('student_id', studentId)
        .eq('status', 'active')
        .order('id')
        .range(from, to)
    ),
  ])
  if (hw.error || done.error) throw new Error((hw.error ?? done.error)!.message)

  const assignments = hw.data
    // Serbest bırakılan (iptal) kalem öğrenciye verilmiş yük sayılmaz.
    .filter(h => h.book_test_id && unitSet.has(h.book_test_id) && h.status !== 'cancelled')
    .map(h => ({
      unitId: h.book_test_id!,
      batchId: h.homework_batch_id,
      date: localDateString(new Date(one(h.homework_batches)!.created_at)),
    }))
  const completions = done.data
    .filter(c => unitSet.has(c.book_test_id))
    // Olay tarihi esastır: öğrencinin çalışma günü, yoksa onay günü.
    .map(c => ({ unitId: c.book_test_id, date: c.studied_on ?? localDateString(new Date(c.completed_at)) }))

  return buildTopicTable({
    examDate: exam.examDate,
    topics: [...topicMap.values()],
    sections: [...sections.values()],
    assignments,
    completions,
    questions: exam.questions,
  })
}
