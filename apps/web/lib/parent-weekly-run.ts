import 'server-only'

import type { SupabaseClient } from '@supabase/supabase-js'
import { fetchAllRows } from '@iz/shared/fetch-all'
import type { SendInput, SendStatus } from '@/lib/email'
import { parentWeeklyEmail } from '@/lib/email-templates'
import {
  PARENT_WEEKLY_EVENT,
  PARENT_WEEKLY_KIND,
  parentWeeklyDedupeKey,
  summarizeWeek,
  unsubscribePath,
  worthSending,
  type WeeklyBatch,
} from '@/lib/parent-weekly'

// VELİ HAFTALIK ÖZETİ — cron adımı (182). Saf kurallar lib/parent-weekly.ts'te.
// `send` dışarıdan verilir: test gerçek e-posta göndermeden akışı sınar.

type Nested<T> = T | T[] | null
const one = <T,>(v: Nested<T>): T | null => (Array.isArray(v) ? (v[0] ?? null) : v)

export interface ParentWeeklyResult {
  counts: Record<SendStatus, number>
  /** Gönderime değmeyen (boş hafta) ya da kapatılmış alıcılar. */
  skipped: number
  error?: string
}

export async function runParentWeekly(
  db: SupabaseClient,
  now: Date,
  budget: number,
  send: (input: SendInput) => Promise<SendStatus>
): Promise<ParentWeeklyResult> {
  const counts: Record<SendStatus, number> = { sent: 0, duplicate: 0, skipped: 0, failed: 0 }
  if (budget <= 0) return { counts, skipped: 0 }

  const links = await fetchAllRows((from, to) =>
    db
      .from('parent_student_links')
      .select('parent_profile_id, student_id, workspace_id, students!inner(full_name, status), profiles:parent_profile_id(full_name, email)')
      .eq('status', 'active')
      .eq('students.status', 'active')
      .order('id')
      .range(from, to)
  )
  if (links.error) return { counts, skipped: 0, error: `baglanti:${links.error.message.slice(0, 80)}` }

  const parentIds = [...new Set(links.data.map(l => l.parent_profile_id as string))]
  const studentIds = [...new Set(links.data.map(l => l.student_id as string))]
  if (!parentIds.length) return { counts, skipped: 0 }

  const [prefs, batches, sessions] = await Promise.all([
    db
      .from('notification_preferences')
      .select('profile_id')
      .eq('event', PARENT_WEEKLY_EVENT)
      .eq('enabled', false)
      .in('profile_id', parentIds),
    fetchAllRows((from, to) =>
      db
        .from('homework_batches')
        .select('student_id, due_date, homework_items(status, rejected_at)')
        .eq('status', 'active')
        .in('student_id', studentIds)
        .order('id')
        .range(from, to)
    ),
    db
      .from('service_sessions')
      .select('student_id, planned_at, current_planned_at')
      .eq('status', 'planlandi')
      .in('student_id', studentIds)
      .gte('current_planned_at', now.toISOString())
      .lte('current_planned_at', new Date(now.getTime() + 8 * 86_400_000).toISOString())
      .order('current_planned_at'),
  ])
  // Tercih okunamazsa HİÇ gönderilmez: kapatmış veliye ileti gitmesi,
  // bir haftalık özetin eksik kalmasından kötüdür.
  if (prefs.error) return { counts, skipped: 0, error: `tercih:${prefs.error.message.slice(0, 80)}` }
  if (batches.error) return { counts, skipped: 0, error: `odev:${batches.error.message.slice(0, 80)}` }

  const optedOut = new Set((prefs.data ?? []).map(p => p.profile_id as string))
  const batchesByStudent = new Map<string, WeeklyBatch[]>()
  for (const b of batches.data) {
    const list = batchesByStudent.get(b.student_id as string) ?? []
    list.push(b as unknown as WeeklyBatch)
    batchesByStudent.set(b.student_id as string, list)
  }
  // Ders sorgusu düşerse "sıradaki ders" satırı yazılmaz; özet yine gider.
  const nextSession = new Map<string, string>()
  for (const s of sessions.error ? [] : (sessions.data ?? [])) {
    const at = (s.current_planned_at ?? s.planned_at) as string | null
    if (at && !nextSession.has(s.student_id as string)) nextSession.set(s.student_id as string, at)
  }

  let skipped = 0
  let used = 0
  for (const link of links.data) {
    const parentId = link.parent_profile_id as string
    const studentId = link.student_id as string
    const parent = one(link.profiles as Nested<{ full_name: string | null; email: string | null }>)
    const student = one(link.students as Nested<{ full_name: string }>)
    const unsub = unsubscribePath(parentId)
    if (optedOut.has(parentId) || !parent?.email || !student || !unsub) {
      skipped++
      continue
    }
    const summary = summarizeWeek(batchesByStudent.get(studentId) ?? [], now)
    const next = nextSession.get(studentId) ?? null
    if (!worthSending(summary, next)) {
      skipped++
      continue
    }
    if (used >= budget) break
    used++
    const status = await send({
      kind: PARENT_WEEKLY_KIND,
      dedupeKey: parentWeeklyDedupeKey(parentId, studentId, now),
      to: parent.email,
      profileId: parentId,
      workspaceId: link.workspace_id as string,
      content: parentWeeklyEmail({
        parentName: parent.full_name,
        studentName: student.full_name,
        studentId,
        summary,
        nextSessionAt: next,
        unsubscribePath: unsub,
      }),
    })
    counts[status]++
  }
  return { counts, skipped }
}
