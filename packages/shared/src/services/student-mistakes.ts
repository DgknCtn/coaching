import type { SupabaseClient } from '@supabase/supabase-js'
import { z } from 'zod'
import { firstIssue, uuidSchema } from '../validation'
import { dbErrorToTr } from '../errors'
import { PHOTO_BUCKET } from '../mistakes/load'
import {
  mistakeInputSchema,
  mistakeRow,
  photoPathAllowed,
  questionLogRow,
  questionLogSchema,
  type MistakeInput,
  type QuestionLogInput,
} from '../mistakes/schema'

// HATA DEFTERİ — öğrenci işlemleri, web ve mobil için TEK uygulama
// (migration 161, docs/mobile-plan.md §3.2). Yazma öğrencinin kendi
// oturumuyla; RLS yalnız kendi kayıtlarına izin verir. Kutu ve sonraki
// tekrar tarihi YALNIZ record_mistake_review ile değişir.

export type StudentCtx = { studentId: string; workspaceId: string }
type Result = { error?: string }

/**
 * `opts.id` (istemcinin ürettiği UUID) verilirse kayıt O kimlikle açılır ve
 * aynı kimlikle tekrar çağrı KOPYA AÇMAZ: birincil anahtar çakışması
 * (23505) "zaten kaydedildi" sayılır. Mobil çevrimdışı kuyruk buna dayanır:
 * yanıtı kaybolan bir istek güvenle yeniden gönderilir.
 */
export async function createMistake(
  db: SupabaseClient,
  ctx: StudentCtx,
  input: MistakeInput,
  opts: { id?: string } = {}
): Promise<Result & { id?: string }> {
  const parsed = mistakeInputSchema.safeParse(input)
  if (!parsed.success) return { error: firstIssue(parsed.error) }
  if (opts.id !== undefined && !uuidSchema.safeParse(opts.id).success) return { error: 'Geçersiz kayıt kimliği.' }
  const v = parsed.data
  // Fotoğraf yolu yalnız bu öğrencinin klasöründe olabilir (depolama kuralı
  // da aynısını uygular); başkasının dosyası kayda bağlanamaz.
  if (!photoPathAllowed(v.questionPhotoPath, ctx.workspaceId, ctx.studentId) || !photoPathAllowed(v.solutionPhotoPath, ctx.workspaceId, ctx.studentId))
    return { error: 'Fotoğraf yüklenemedi; yeniden deneyin.' }
  const { data, error } = await db
    .from('mistakes')
    .insert({
      ...(opts.id ? { id: opts.id } : {}),
      ...mistakeRow(v),
      workspace_id: ctx.workspaceId,
      student_id: ctx.studentId,
      created_by_role: 'student',
    })
    .select('id')
    .single()
  if (error?.code === '23505' && opts.id) return { id: opts.id }
  if (error || !data) return { error: dbErrorToTr(error?.message ?? 'Hata kaydedilemedi.') }
  // Kutu 1 ve ilk tekrar (bugün) mistakes_init tetikleyicisinden gelir.
  return { id: data.id as string }
}

export async function reviewMistake(
  db: SupabaseClient,
  mistakeId: string,
  result: 'knew' | 'missed'
): Promise<Result & { status?: string; nextReviewOn?: string | null }> {
  const parsed = z.object({ id: uuidSchema, result: z.enum(['knew', 'missed']) }).safeParse({ id: mistakeId, result })
  if (!parsed.success) return { error: firstIssue(parsed.error) }
  const { data, error } = await db.rpc('record_mistake_review', { p_mistake_id: parsed.data.id, p_result: parsed.data.result })
  if (error) return { error: dbErrorToTr(error.message) }
  const r = data as { status: string; next_review_on: string | null }
  return { status: r.status, nextReviewOn: r.next_review_on }
}

export async function setMistakeArchived(db: SupabaseClient, ctx: StudentCtx, mistakeId: string, archived: boolean): Promise<Result> {
  const parsed = uuidSchema.safeParse(mistakeId)
  if (!parsed.success) return { error: firstIssue(parsed.error) }
  const { error } = await db
    .from('mistakes')
    .update({ status: archived ? 'archived' : 'review' })
    .eq('id', parsed.data)
    .eq('student_id', ctx.studentId)
  if (error) return { error: dbErrorToTr(error.message) }
  return {}
}

export async function deleteMistake(db: SupabaseClient, ctx: StudentCtx, mistakeId: string): Promise<Result> {
  const parsed = uuidSchema.safeParse(mistakeId)
  if (!parsed.success) return { error: firstIssue(parsed.error) }
  const { data: row } = await db
    .from('mistakes')
    .select('question_photo_path, solution_photo_path')
    .eq('id', parsed.data)
    .eq('student_id', ctx.studentId)
    .maybeSingle()
  if (!row) return { error: 'Kayıt bulunamadı.' }
  const { error } = await db.from('mistakes').delete().eq('id', parsed.data).eq('student_id', ctx.studentId)
  if (error) return { error: dbErrorToTr(error.message) }
  // Fotoğraflar hemen silinir; olmazsa 166'daki tetikleyici kuyruğa alır.
  const paths = [row.question_photo_path, row.solution_photo_path].filter((p): p is string => !!p)
  if (paths.length) await db.storage.from(PHOTO_BUCKET).remove(paths)
  return {}
}

export async function logQuestions(db: SupabaseClient, ctx: StudentCtx, input: QuestionLogInput): Promise<Result> {
  const parsed = questionLogSchema.safeParse(input)
  if (!parsed.success) return { error: firstIssue(parsed.error) }
  const { error } = await db
    .from('question_logs')
    .insert({ ...questionLogRow(parsed.data), workspace_id: ctx.workspaceId, student_id: ctx.studentId })
  if (error) return { error: dbErrorToTr(error.message) }
  return {}
}

export async function deleteQuestionLog(db: SupabaseClient, ctx: StudentCtx, logId: string): Promise<Result> {
  const parsed = uuidSchema.safeParse(logId)
  if (!parsed.success) return { error: firstIssue(parsed.error) }
  const { error } = await db.from('question_logs').delete().eq('id', parsed.data).eq('student_id', ctx.studentId)
  if (error) return { error: dbErrorToTr(error.message) }
  return {}
}
