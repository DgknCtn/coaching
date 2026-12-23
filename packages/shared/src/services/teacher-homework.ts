import type { SupabaseClient } from '@supabase/supabase-js'
import { firstIssue, homeworkBatchSchema, uuidSchema } from '../validation'
import { dbErrorToTr } from '../errors'
import { logAudit } from '../audit'
import { trackFeature } from '../telemetry'

// ÖDEV YAYINLAMA — web (/teacher/students/[id]/homework/new) ve mobil (Ödev
// ver) için TEK uygulama (docs/mobile-plan.md §3.2). Çalışma alanı istemciden
// değil çağıranın oturum bağlamından gelir; yetki create_homework_batch'te.

export interface HomeworkItemInput {
  student_book_assignment_id: string
  book_test_id: string
  /** Revize Mini 02: açık kalem devirle plana girdi (155). */
  carry?: true
}

export type PublishResult =
  | {
      success: true
      error?: undefined
      flowWarning?: string
      attachFailed: boolean
      batchId?: string
      planId: string | null
      planNo: number | null
      createdPlan: boolean
      added: number
    }
  | {
      error: string
      success?: undefined
      flowWarning?: undefined
      attachFailed?: undefined
      batchId?: undefined
      planId?: undefined
      planNo?: undefined
      createdPlan?: undefined
      added?: undefined
    }

/**
 * İlk hafta kurulumu: öğrencinin HİÇ haftası yoksa teslim gününün sonuna kadar
 * süren bir hafta açar. Açık hafta olmadan Haftam boştur ve ilk ödev
 * öğrencinin önüne düşmez. Haftası olmuş öğrencide karar öğretmenindir.
 */
export async function ensureFirstWeek(db: SupabaseClient, v: { studentId: string; dueDate: string }, now: Date = new Date()): Promise<void> {
  const { data, error } = await db.from('weekly_flows').select('id').eq('student_id', v.studentId).limit(1)
  if (error || data.length) return
  await db.rpc('open_weekly_flow', {
    p_student_id: v.studentId,
    p_starts_at: now.toISOString(),
    p_due_at: new Date(`${v.dueDate}T23:59:00+03:00`).toISOString(),
    p_due_source: 'custom',
    p_anchor_service_id: null,
  })
}

export async function publishHomework(
  db: SupabaseClient,
  sessionWorkspaceId: string,
  input: {
    workspaceId: string
    termId: string
    studentId: string
    dueDate: string
    titleSuffix?: string
    items: HomeworkItemInput[]
    note?: string
    dueAt?: string
    planId?: string | null
  }
): Promise<PublishResult> {
  const { workspaceId, termId, studentId, dueDate, titleSuffix, items, note, dueAt, planId } = input
  if (planId && !uuidSchema.safeParse(planId).success) return { error: 'Geçersiz ödev planı.' }
  const parsed = homeworkBatchSchema.safeParse({ workspaceId, termId, studentId, dueDate, dueAt, title: titleSuffix, note, items })
  if (!parsed.success) return { error: firstIssue(parsed.error) }

  const { data, error } = await db.rpc('create_homework_batch', {
    p_workspace_id: sessionWorkspaceId,
    p_academic_term_id: termId,
    p_student_id: studentId,
    p_due_date: dueDate,
    p_description: parsed.data.note || null,
    p_items: items,
    p_due_at: parsed.data.dueAt ?? null,
    p_plan_id: planId ?? null,
    p_title_suffix: parsed.data.title || null,
  })
  if (error) return { error: dbErrorToTr(error.message) }

  const result = (data ?? {}) as {
    homework_batch_id?: string
    plan_id?: string
    plan_no?: number
    created_plan?: boolean
    created_batch?: boolean
    added?: number
  }
  const batchId = result.homework_batch_id
  const attach = batchId && result.created_batch ? await attachAndExplain(db, batchId) : undefined

  await logAudit(db, {
    workspaceId: sessionWorkspaceId,
    action: 'homework.publish',
    entityType: 'student',
    entityId: parsed.data.studentId,
    detail: { itemCount: parsed.data.items.length, dueDate: parsed.data.dueDate, dueAt: parsed.data.dueAt ?? null },
  })
  await trackFeature(db, sessionWorkspaceId, 'homework.publish')

  return {
    success: true,
    flowWarning: attach?.warning,
    attachFailed: attach?.failed ?? false,
    batchId,
    planId: result.plan_id ?? null,
    planNo: result.plan_no ?? null,
    createdPlan: result.created_plan ?? false,
    added: result.added ?? 0,
  }
}

/**
 * Ödevi aktif haftalık akışa bağlar ve SONUCU AÇIKLAR; iki "bağlanmadı"
 * nedeni ayrı söylenir.
 */
export async function attachAndExplain(db: SupabaseClient, batchId: string): Promise<{ failed: boolean; warning?: string }> {
  const { data: attachedFlowId, error } = await db.rpc('attach_batch_to_flow', { p_batch_id: batchId })
  if (error) {
    return {
      failed: true,
      warning: 'Ödev yayınlandı ama haftalık akışa bağlanamadı. Yeniden yayınlamayın — yalnız bağlamayı tekrar deneyin.',
    }
  }
  if (attachedFlowId !== null) return { failed: false }
  const { data: batch } = await db.from('homework_batches').select('student_id').eq('id', batchId).maybeSingle()
  const { data: flow, error: flowError } = batch
    ? await db.from('weekly_flows').select('id').eq('student_id', batch.student_id).eq('status', 'active').maybeSingle()
    : { data: null, error: null }
  if (!flowError && batch && !flow) {
    return { failed: false, warning: 'Ödev yayınlandı. Öğrencinin açık bir çalışma haftası olmadığı için bir haftaya bağlanmadı.' }
  }
  if (!flowError && flow) {
    return {
      failed: false,
      warning:
        'Ödev yayınlandı. Son teslimi aktif haftanın kapanışından sonra olduğu için bu haftanın toplamına eklenmedi; Yaklaşan Ödevler’de bekliyor.',
    }
  }
  return { failed: false, warning: 'Ödev yayınlandı ama bu haftanın toplamına eklenmedi.' }
}
