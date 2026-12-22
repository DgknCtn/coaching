import type { SupabaseClient } from '@supabase/supabase-js'
import { z } from 'zod'
import { firstIssue, uuidSchema } from '../validation'
import { dbErrorToTr } from '../errors'
import { logAudit } from '../audit'

// ÖĞRETMEN ONAYLARI — web (/teacher/tasks, öğrenci detayı) ve mobil (Onaylar)
// için TEK uygulama (docs/mobile-plan.md §3.2). Yetki RPC'lerde
// (has_workspace_role); onay ve iade denetim kaydına yazılır.

export type ApprovalResult =
  | { success: true; error?: undefined; approved?: number }
  | { error: string; success?: undefined; approved?: undefined }

export async function approveItem(db: SupabaseClient, workspaceId: string, homeworkItemId: string): Promise<ApprovalResult> {
  const parsed = uuidSchema.safeParse(homeworkItemId)
  if (!parsed.success) return { error: firstIssue(parsed.error) }
  const { error } = await db.rpc('approve_homework_item', { p_homework_item_id: parsed.data })
  if (error) return { error: dbErrorToTr(error.message) }
  await logAudit(db, { workspaceId, action: 'homework.approve', entityType: 'homework_item', entityId: parsed.data })
  return { success: true }
}

const selectionSchema = z.array(uuidSchema).min(1, 'En az bir çalışma seçin.').max(500)

const rejectSchema = z.object({
  homeworkItemId: uuidSchema,
  note: z.string().trim().max(500).optional().or(z.literal('')),
})

export async function rejectItem(db: SupabaseClient, workspaceId: string, homeworkItemId: string, note?: string): Promise<ApprovalResult> {
  const parsed = rejectSchema.safeParse({ homeworkItemId, note })
  if (!parsed.success) return { error: firstIssue(parsed.error) }
  const { error } = await db.rpc('reject_homework_item', {
    p_homework_item_id: parsed.data.homeworkItemId,
    p_note: parsed.data.note || null,
  })
  if (error) return { error: dbErrorToTr(error.message) }
  await logAudit(db, {
    workspaceId,
    action: 'homework.reject',
    entityType: 'homework_item',
    entityId: parsed.data.homeworkItemId,
    detail: { hasNote: !!parsed.data.note },
  })
  return { success: true }
}

/** Toplu ret RPC'si yok: tek tek, sekizerli gider. Kısmi başarı gizlenmez. */
export async function rejectSelected(
  db: SupabaseClient,
  workspaceId: string,
  homeworkItemIds: string[],
  note?: string
): Promise<{ success: true; error?: undefined; returned: number; failed: number } | { error: string; success?: undefined }> {
  const parsed = z.object({ ids: selectionSchema, note: rejectSchema.shape.note }).safeParse({ ids: homeworkItemIds, note })
  if (!parsed.success) return { error: firstIssue(parsed.error) }
  const { ids } = parsed.data
  const errors: string[] = []
  for (let i = 0; i < ids.length; i += 8) {
    const results = await Promise.all(
      ids.slice(i, i + 8).map(id => db.rpc('reject_homework_item', { p_homework_item_id: id, p_note: parsed.data.note || null }))
    )
    for (const { error } of results) if (error) errors.push(error.message)
  }
  const returned = ids.length - errors.length
  if (returned === 0) return { error: dbErrorToTr(errors[0]) }
  await logAudit(db, {
    workspaceId,
    action: 'homework.reject',
    entityType: 'homework_item',
    entityId: ids[0],
    detail: { count: returned, hasNote: !!parsed.data.note },
  })
  return { success: true, returned, failed: errors.length }
}

/**
 * Seçili kalemleri onaylar (R6-08). Kaç kalemin gerçekten onaylandığı
 * döndürülür — kısmi başarı gizlenmez.
 */
export async function approveSelected(db: SupabaseClient, homeworkItemIds: string[], studiedOn?: string): Promise<ApprovalResult> {
  const parsed = selectionSchema.safeParse(homeworkItemIds)
  if (!parsed.success) return { error: firstIssue(parsed.error) }
  const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().safeParse(studiedOn || undefined)
  if (!day.success) return { error: 'Geçersiz çalışma günü.' }
  if (day.data) {
    const { error: dayError } = await db.rpc('set_homework_items_studied_on', { p_item_ids: parsed.data, p_date: day.data })
    if (dayError) return { error: dbErrorToTr(dayError.message) }
  }
  const { data, error } = await db.rpc('approve_selected_homework_items', { p_homework_item_ids: parsed.data })
  if (error) return { error: dbErrorToTr(error.message) }
  return { success: true, approved: Number((data as { approved?: number })?.approved ?? 0) }
}
