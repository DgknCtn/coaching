import type { SupabaseClient } from '@supabase/supabase-js'
import type { CurriculumCourse, CurriculumNode } from '../curriculum-catalog'
import { nodeForUnit, type PageRangeNode } from '../curriculum-coverage'
import { isThemeRow } from '../exam-distribution'
import { bookPart, buildExamPrep, type ExamPrep, type PrepBook, type PrepGroupInput, type PrepSection, type PrepSub } from '../exam-prep'
import { fetchAllRows } from '../fetch-all'
import { unitLabel } from '../unit-labels'
import type { PlannedExam } from './exam-distributions'
import { loadUnitEvents } from './unit-events'

// SINAVA HAZIRLIK YÜKLEYİCİSİ (Revize 5.0). Yalnız SEÇİLİ sınav için
// çalışır. Yeni veri girilmez: kitap planı, eşlemeler, ödev ve onaylar.
//
// SAYFANIN KONUSU: önce resmî eşleme (sayfa aralığı, bölüm; 187/190), yoksa
// "Konularınız" bağı (book_section_topics → topic_curriculum_links). Biri
// yeter: yalnız konuya bağlı kitap sınav ekranında görünmüyordu.

type Nested<T> = T | T[] | null
const one = <T,>(v: Nested<T>): T | null => (Array.isArray(v) ? (v[0] ?? null) : v)
const inChunks = async <T,>(ids: string[], run: (part: string[]) => Promise<T[]>): Promise<T[]> => {
  const out: T[] = []
  for (let i = 0; i < ids.length; i += 200) out.push(...(await run(ids.slice(i, i + 200))))
  return out
}

const ROLE_NOTE: Record<string, string> = { pekistirme: 'pekiştirme', yeniden_temas: 'yeniden temas' }

export async function loadExamPrep(
  db: SupabaseClient,
  workspaceId: string,
  studentId: string,
  input: {
    exam: PlannedExam
    previousExamDate: string | null
    today: string
    courses: CurriculumCourse[]
    /** Çıktı → MEB'in kısa konu adı (dağılımlardan). */
    shortLabels?: ReadonlyMap<string, string>
  }
): Promise<ExamPrep> {
  const { exam } = input
  const themes = input.courses.flatMap(c => c.themes)
  const themeById = new Map(themes.map(t => [t.id, t]))
  const outcomeById = new Map(themes.flatMap(t => t.outcomes.map(o => [o.id, o] as const)))
  const hasResult = exam.score !== null

  // 1) KONULAR: sınavın kendi satırları, yoksa temaları, o da yoksa konuları.
  const themeIds = [...new Set([...exam.rows.map(r => r.themeId), ...(exam.themeIds ?? [])].filter((x): x is string => !!x && themeById.has(x)))]
  const rowTopicIds = exam.rows.filter(r => !r.themeId && r.topicId).map(r => r.topicId!)
  const topicIds = [...new Set(themeIds.length ? rowTopicIds : [...rowTopicIds, ...(exam.rows.length ? [] : exam.topicIds)])]

  const [topicRes, planRes, linkRes] = await Promise.all([
    topicIds.length ? db.from('topics').select('id, name').in('id', topicIds) : { data: [], error: null },
    db.from('student_curriculum_items').select('topic_id, start_date').eq('workspace_id', workspaceId).eq('student_id', studentId),
    db.from('topic_curriculum_links').select('topic_id, theme_id, outcome_id').eq('workspace_id', workspaceId),
  ])
  if (topicRes.error) throw topicRes.error
  if (planRes.error) throw planRes.error
  const topicName = new Map(((topicRes.data ?? []) as { id: string; name: string }[]).map(t => [t.id, t.name]))
  const links = new Map<string, { theme_id: string; outcome_id: string | null }[]>()
  for (const l of (linkRes.error ? [] : (linkRes.data ?? [])) as { topic_id: string; theme_id: string; outcome_id: string | null }[]) {
    links.set(l.topic_id, [...(links.get(l.topic_id) ?? []), l])
  }

  // İŞLENMEDİ: konuya bağlı müfredat satırlarının hepsi bugünden sonra
  // başlıyorsa. Bağ yoksa işlenmiş sayılır (bilinmeyen gri gösterilmez).
  const starts = new Map<string, string[]>()
  const addStart = (key: string, d: string) => starts.set(key, [...(starts.get(key) ?? []), d])
  for (const p of (planRes.data ?? []) as { topic_id: string; start_date: string | null }[]) {
    if (!p.start_date) continue
    addStart(`topic:${p.topic_id}`, p.start_date)
    for (const t of new Set((links.get(p.topic_id) ?? []).map(l => l.theme_id))) addStart(`theme:${t}`, p.start_date)
  }
  const notTaught = (key: string) => {
    const s = starts.get(key)
    return !!s && s.every(d => d > input.today)
  }

  const groups: PrepGroupInput[] = []
  const sum = (rows: { questions: number | null }[]) =>
    rows.some(r => r.questions !== null) ? rows.reduce((s, r) => s + (r.questions ?? 0), 0) : null
  for (const id of themeIds) {
    const t = themeById.get(id)!
    const rows = exam.rows.filter(r => r.themeId === id)
    const own = rows.find(isThemeRow)
    const subs = new Map<string, PrepSub>()
    for (const o of t.outcomes) subs.set(o.id, { key: o.id, label: input.shortLabels?.get(o.id) ?? o.text ?? o.code, questions: null, hits: null })
    for (const r of rows) {
      if (r === own) continue
      const key = r.outcomeId ?? `satir:${r.label}`
      const cur = subs.get(key)
      const seen = cur && (cur.questions !== null || cur.hits !== null)
      subs.set(key, {
        key,
        label: seen ? `${cur.label} · ${r.label}` : r.label,
        questions: r.questions === null ? (cur?.questions ?? null) : (cur?.questions ?? 0) + r.questions,
        hits: r.scenarioHits === null ? null : Math.max(cur?.hits ?? 0, r.scenarioHits),
      })
    }
    groups.push({
      key: `theme:${id}`, name: t.name, hours: t.hours, questions: sum(rows),
      hits: own?.scenarioHits ?? null, hitsTotal: own?.scenarioTotal ?? null, notTaught: notTaught(`theme:${id}`), subs: [...subs.values()],
    })
  }
  for (const id of topicIds) {
    const rows = exam.rows.filter(r => !r.themeId && r.topicId === id)
    groups.push({
      key: `topic:${id}`, name: topicName.get(id) ?? rows[0]?.label ?? 'Konu', hours: null, questions: sum(rows),
      hits: rows[0]?.scenarioHits ?? null, hitsTotal: rows[0]?.scenarioTotal ?? null, notTaught: notTaught(`topic:${id}`), subs: [],
    })
  }
  for (const r of exam.rows.filter(r => !r.themeId && !r.topicId)) {
    groups.push({
      key: `satir:${r.label}`, name: r.label, hours: null, questions: r.questions, hits: r.scenarioHits, hitsTotal: r.scenarioTotal, notTaught: false, subs: [],
    })
  }
  const keys = new Set(groups.map(g => g.key))
  const questions = exam.questions.map(q => {
    const theme = q.outcomeId ? outcomeById.get(q.outcomeId)?.themeId : undefined
    const linked = q.topicId ? [...new Set((links.get(q.topicId) ?? []).map(l => l.theme_id))] : []
    const groupKey =
      [theme && `theme:${theme}`, q.topicId && `topic:${q.topicId}`, linked.length === 1 && `theme:${linked[0]}`].find((k): k is string => !!k && keys.has(k)) ?? null
    return { groupKey, subKey: q.outcomeId ?? null, points: q.points, maxPoints: q.maxPoints }
  })
  const build = (books: PrepBook[], sections: PrepSection[], events: Awaited<ReturnType<typeof loadUnitEvents>>) =>
    buildExamPrep({ examDate: exam.examDate, today: input.today, previousExamDate: input.previousExamDate, hasResult, groups, books, sections, questions, ...events })
  const none = { assignments: [], completions: [] }
  if (groups.length === 0) return build([], [], none)

  // 2) KİTAPLAR: kapsam ve rol kitap planından. Aynı kitap iki dönemde
  //    atanmışsa kaldırılmamış olan geçerli.
  const { data: assignRows, error: assignError } = await db
    .from('student_book_assignments')
    .select('book_id, scope_id, role, status, academic_scopes(name), books(title, tracking_mode, level_exam)')
    .eq('workspace_id', workspaceId)
    .eq('student_id', studentId)
  if (assignError) throw assignError
  type Assign = {
    book_id: string; scope_id: string | null; role: string | null; status: string
    academic_scopes: Nested<{ name: string }>; books: Nested<{ title: string; tracking_mode: string | null; level_exam: string | null }>
  }
  const assigned = new Map<string, Assign>()
  for (const a of (assignRows ?? []) as unknown as Assign[]) {
    if (!assigned.has(a.book_id) || a.status !== 'archived') assigned.set(a.book_id, a)
  }
  if (assigned.size === 0) return build([], [], none)
  const course = input.courses.find(c => c.themes.some(t => themeIds.includes(t.id)))
  const books: PrepBook[] = [...assigned.values()].map(a => {
    const b = one(a.books)
    const removed = a.status === 'archived'
    const part = bookPart({ scopeId: a.scope_id, role: a.role, levelExam: b?.level_exam ?? null, removed }, { scopeId: exam.scopeId, courseLevel: course?.levelExam ?? null })
    const from = b?.level_exam ?? one(a.academic_scopes)?.name
    return {
      id: a.book_id,
      title: b?.title ?? 'Kitap',
      unitLabel: unitLabel(b?.tracking_mode ?? null),
      part,
      note: part === 'pekistirme' ? (ROLE_NOTE[a.role ?? ''] ?? null) : part === 'ek' ? (removed ? 'kaldırılmış kitaptan ek çalışma' : `${from ? `${from} ` : 'başka '}kitabından ek çalışma`) : null,
    }
  })

  // 3) BÖLÜMLER ve bağları.
  const bookIds = [...assigned.keys()]
  const [secRes, mapRes, rangeRes] = await Promise.all([
    db.from('book_sections').select('id, parent_section_id, title, page_start, page_end, book_id').in('book_id', bookIds).eq('status', 'active').order('order_index'),
    db.from('book_section_curriculum').select('section_id, theme_id, outcome_id').in('book_id', bookIds),
    db.from('book_page_curriculum').select('book_id, page_start, page_end, theme_id, outcome_id').in('book_id', bookIds),
  ])
  if (secRes.error) throw secRes.error
  type Sec = { id: string; parent_section_id: string | null; title: string; page_start: number | null; page_end: number | null; book_id: string }
  const secs = new Map(((secRes.data ?? []) as Sec[]).map(s => [s.id, s]))
  const tree = new Map([...secs.values()].map(s => [s.id, { id: s.id, parentId: s.parent_section_id }]))
  type MapRow = { section_id: string; theme_id: string; outcome_id: string | null }
  const mappings = new Map<string, CurriculumNode>(
    ((mapRes.error ? [] : (mapRes.data ?? [])) as MapRow[]).map(r => [r.section_id, { themeId: r.theme_id, outcomeId: r.outcome_id }])
  )
  const ranges = new Map<string, PageRangeNode[]>()
  type RangeRow = { book_id: string; page_start: number; page_end: number; theme_id: string; outcome_id: string | null }
  for (const r of (rangeRes.error ? [] : (rangeRes.data ?? [])) as RangeRow[]) {
    ranges.set(r.book_id, [...(ranges.get(r.book_id) ?? []), { start: r.page_start, end: r.page_end, node: { themeId: r.theme_id, outcomeId: r.outcome_id } }])
  }
  const secTopics = new Map<string, string[]>()
  const stRows = await inChunks([...secs.keys()], async part => {
    const { data, error } = await db.from('book_section_topics').select('section_id, topic_id').in('section_id', part)
    if (error) throw error
    return (data ?? []) as { section_id: string; topic_id: string }[]
  })
  for (const r of stRows) secTopics.set(r.section_id, [...(secTopics.get(r.section_id) ?? []), r.topic_id])

  /** Bölümün "Konularınız" bağı: kendi, yoksa üst bölümünün. */
  const topicsOf = (s: Sec) => secTopics.get(s.id) ?? (s.parent_section_id ? secTopics.get(s.parent_section_id) : undefined) ?? []
  const place = (s: Sec, page: number | null): { groupKey: string; subKey: string | null; range: PageRangeNode | null } | null => {
    const mine = ranges.get(s.book_id) ?? []
    const node = nodeForUnit({ sectionId: s.id, pageStart: page }, tree, mappings, mine)
    if (node) {
      const hit = page === null ? undefined : mine.find(r => page >= r.start && page <= r.end)
      const key = `theme:${node.themeId}`
      if (keys.has(key)) return { groupKey: key, subKey: node.outcomeId, range: hit ?? null }
    }
    const topics = topicsOf(s)
    const direct = topics.find(t => keys.has(`topic:${t}`))
    if (direct) return { groupKey: `topic:${direct}`, subKey: null, range: null }
    // Resmî eşleme başka bir temayı söylüyorsa konu bağı onu ezmez.
    if (node) return null
    const via = topics.flatMap(t => links.get(t) ?? []).filter(l => keys.has(`theme:${l.theme_id}`))
    if (via.length === 0) return null
    const outcomes = new Set(via.map(l => l.outcome_id))
    return { groupKey: `theme:${via[0].theme_id}`, subKey: outcomes.size === 1 ? via[0].outcome_id : null, range: null }
  }

  // 4) Yalnız ilgili bölümlerin birimleri okunur.
  const relevant = [...secs.values()].filter(s => ranges.has(s.book_id) || place(s, null) !== null)
  type Unit = { id: string; section_id: string; page_start: number | null }
  const unitRows = await inChunks(relevant.map(s => s.id), async part => {
    const r = await fetchAllRows<Unit>((from, to) =>
      db.from('book_tests').select('id, section_id, page_start').in('section_id', part).neq('status', 'archived').order('id').range(from, to)
    )
    if (r.error) throw new Error(r.error.message)
    return r.data
  })
  const bySection = new Map<string, Unit[]>()
  for (const u of unitRows) {
    const list = bySection.get(u.section_id)
    if (list) list.push(u)
    else bySection.set(u.section_id, [u])
  }
  const sections = new Map<string, PrepSection>()
  const unitSet = new Set<string>()
  for (const s of relevant) {
    for (const u of bySection.get(s.id) ?? []) {
      const p = place(s, u.page_start)
      if (!p) continue
      const id = `${s.id}:${p.groupKey}:${p.subKey ?? ''}:${p.range?.start ?? ''}`
      let e = sections.get(id)
      if (!e) {
        e = {
          id, bookId: s.book_id, title: s.title, groupKey: p.groupKey, subKey: p.subKey, unitIds: [],
          pageStart: p.range ? Math.max(p.range.start, s.page_start ?? p.range.start) : s.page_start,
          pageEnd: p.range ? Math.min(p.range.end, s.page_end ?? p.range.end) : s.page_end,
        }
        sections.set(id, e)
      }
      e.unitIds.push(u.id)
      unitSet.add(u.id)
    }
  }
  return build(books, [...sections.values()], unitSet.size ? await loadUnitEvents(db, workspaceId, studentId, unitSet) : none)
}
