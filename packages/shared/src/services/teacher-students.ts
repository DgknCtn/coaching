import type { SupabaseClient } from '@supabase/supabase-js'
import { logAudit } from '../audit'
import { dbErrorToTr } from '../errors'
import { trackFeature } from '../telemetry'
import { firstIssue, SERVICE_DRAFT_OPTIONS, studentCreateSchema, studentSchema, uuidSchema } from '../validation'

// ÖĞRENCİ OLUŞTUR / DÜZENLE / ARŞİVLE — web ve mobil için ortak
// (mobile-app-plan §5.2, docs/mobile-plan.md §3.2). Web eylemleri
// (app/(dashboard)/teacher/students/actions.ts) yalnız yönlendirme ve
// önbellek tazelemesi ekler; kural burada bir kez yazılır.

export type StudentInput = {
  fullName: string
  email?: string
  phone?: string
  guardianPhone?: string
  gradeLevel?: string
  examType?: string
  lessonType?: string
  notes?: string
}

type Result<T = object> = ({ success: true; error?: undefined } & T) | { error: string; success?: undefined }

/**
 * Yeni öğrenci. Hizmet taslakları (R7-04 §5) PASİF açılır ve hatası
 * öğrenciyi geri almaz; ilk not aynı zamanda akademik not olur (R6-07).
 */
export async function createStudent(
  db: SupabaseClient,
  ctx: { workspaceId: string; profileId: string },
  input: StudentInput,
  serviceDrafts: string[] = []
): Promise<Result<{ studentId: string }>> {
  const parsed = studentCreateSchema.safeParse(input)
  if (!parsed.success) return { error: firstIssue(parsed.error) }
  // İstemciden gelen anahtarlar sabit listeye karşı süzülür (CHECK'e takılmasın).
  const drafts = SERVICE_DRAFT_OPTIONS.filter(o => serviceDrafts.includes(o.value))
  // parsed.data yazılır, ham argüman değil: şema trim uyguluyor.
  const v = parsed.data

  const { data, error } = await db
    .from('students')
    .insert({
      workspace_id: ctx.workspaceId,
      primary_teacher_profile_id: ctx.profileId,
      full_name: v.fullName,
      email: v.email || null,
      phone: v.phone || null,
      guardian_phone: v.guardianPhone || null,
      grade_level: v.gradeLevel || null,
      exam_type: v.examType || null,
      lesson_type: v.lessonType || null,
      notes: v.notes || null,
      status: 'active',
    })
    .select('id')
    .single()
  if (error) return { error: dbErrorToTr(error.message) }
  const studentId = data.id as string

  if (drafts.length > 0) {
    const today = new Date().toISOString().slice(0, 10)
    await db.from('student_services').insert(
      drafts.map(d => ({
        workspace_id: ctx.workspaceId,
        student_id: studentId,
        kind: d.kind,
        participation: 'birebir' as const,
        medium: d.medium,
        group_id: null,
        // Yer tutucu düzen: pasif satır oturum üretmez; gerçek gün/saat
        // Ders & Görüşmeler'de girilip aktifleştirilir.
        weekday: 1,
        start_time: '09:00',
        planned_duration_minutes: 60,
        start_date: today,
        status: 'passive' as const,
        created_by_profile_id: ctx.profileId,
      }))
    )
  }

  if (v.notes) await db.rpc('add_academic_note', { p_student_id: studentId, p_note_text: v.notes, p_pinned: false })
  await trackFeature(db, ctx.workspaceId, 'student.create')
  return { success: true, studentId }
}

/** Düzenleme. `notes`/`guardianPhone` tanımsızsa eski değer EZİLMEZ. */
export async function updateStudent(
  db: SupabaseClient,
  ctx: { workspaceId: string },
  studentId: string,
  input: StudentInput
): Promise<Result> {
  const parsed = studentSchema.safeParse(input)
  if (!parsed.success) return { error: firstIssue(parsed.error) }
  const v = parsed.data
  const { error } = await db
    .from('students')
    .update({
      full_name: v.fullName,
      email: v.email || null,
      phone: v.phone || null,
      grade_level: v.gradeLevel || null,
      exam_type: v.examType || null,
      lesson_type: v.lessonType || null,
      ...(input.notes === undefined ? {} : { notes: v.notes || null }),
      ...(input.guardianPhone === undefined ? {} : { guardian_phone: v.guardianPhone || null }),
    })
    .eq('id', studentId)
    .eq('workspace_id', ctx.workspaceId)
  if (error) return { error: dbErrorToTr(error.message) }
  return { success: true }
}

/** Arşiv kim/ne zaman bilgisiyle RPC'den (134), denetim kaydıyla. */
export async function archiveStudent(db: SupabaseClient, ctx: { workspaceId: string }, studentId: string): Promise<Result> {
  const parsed = uuidSchema.safeParse(studentId)
  if (!parsed.success) return { error: firstIssue(parsed.error) }
  const { error } = await db.rpc('archive_student', { p_student_id: parsed.data })
  if (error) return { error: dbErrorToTr(error.message) }
  await logAudit(db, { workspaceId: ctx.workspaceId, action: 'student.archive', entityType: 'student', entityId: parsed.data })
  return { success: true }
}

/** Arşivden aktif listeye dönüş; kota RPC'de denetlenir. */
export async function restoreStudent(db: SupabaseClient, ctx: { workspaceId: string }, studentId: string): Promise<Result> {
  const parsed = uuidSchema.safeParse(studentId)
  if (!parsed.success) return { error: firstIssue(parsed.error) }
  const { error } = await db.rpc('restore_student', { p_student_id: parsed.data })
  if (error) return { error: dbErrorToTr(error.message) }
  await logAudit(db, { workspaceId: ctx.workspaceId, action: 'student.restore', entityType: 'student', entityId: parsed.data })
  return { success: true }
}
