import type { SupabaseClient } from '@supabase/supabase-js'
import { loadOpenWorkTopicIds } from '../open-work'
import { deriveFlowStatuses, summarizeFlow, type FlowItem } from '../curriculum-flow'
import { todayDateString } from '../homework-status'

// ÖĞRENCİNİN AKADEMİK AKIŞI — web (/student/curriculum) ve mobil (Müfredatım)
// için TEK yükleyici (docs/mobile-plan.md §3.2). Salt okunur; durumlar
// (tamamlandı / çalışılıyor / şu an / sırada / sonra) aynı fonksiyondan.

type Nested<T> = T | T[] | null
function one<T>(value: Nested<T>): T | null {
  return Array.isArray(value) ? (value[0] ?? null) : value
}

type Row = {
  id: string
  topic_id: string
  scope_id: string
  start_date: string
  end_date: string
  passed_at: string | null
  note: string | null
  topics: Nested<{ name: string }>
  academic_scopes: Nested<{ name: string }>
}

export async function loadStudentCurriculum(
  db: SupabaseClient,
  ctx: { workspaceId: string; studentId: string },
  rawScope?: string | null,
  today: string = todayDateString()
) {
  const { data: itemRows, error } = await db
    .from('student_curriculum_items')
    .select('id, topic_id, scope_id, start_date, end_date, passed_at, note, topics(name), academic_scopes(name)')
    .eq('student_id', ctx.studentId)
    .eq('workspace_id', ctx.workspaceId)
    .order('sort_order')
  if (error) throw error
  const rows = (itemRows ?? []) as unknown as Row[]

  const scopeMap = new Map<string, string>()
  for (const row of rows) {
    if (!scopeMap.has(row.scope_id)) scopeMap.set(row.scope_id, one(row.academic_scopes)?.name ?? 'Ders')
  }
  const scopes = [...scopeMap.entries()].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, 'tr'))
  const activeScopeId = rawScope && scopes.some(s => s.id === rawScope) ? rawScope : (scopes[0]?.id ?? null)

  const items: FlowItem[] = rows
    .filter(r => r.scope_id === activeScopeId)
    .map(r => ({
      id: r.id,
      topicId: r.topic_id,
      name: one(r.topics)?.name ?? 'Konu',
      startDate: r.start_date,
      endDate: r.end_date,
      passed: r.passed_at !== null,
      note: r.note,
    }))

  const openWorkTopicIds = await loadOpenWorkTopicIds(db, {
    workspaceId: ctx.workspaceId,
    studentId: ctx.studentId,
    topicIds: items.map(i => i.topicId).filter((t): t is string => !!t),
  })
  const statuses = deriveFlowStatuses(items, today, openWorkTopicIds)
  const summary = summarizeFlow(items, statuses)
  return { scopes, activeScopeId, items, statuses, summary }
}
