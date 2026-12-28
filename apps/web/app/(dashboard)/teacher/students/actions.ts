'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { undoableClient } from '@/lib/undo'
import { getTeacherContext } from '@/lib/workspace'
import { uuidSchema, firstIssue } from '@/lib/validation'
import { dbErrorToTr } from '@/lib/auth-errors'
import { assignBook, type AssignResult } from '@iz/shared/services/teacher-books'
import { archiveStudent, createStudent, restoreStudent, updateStudent } from '@iz/shared/services/teacher-students'
import { ensureFirstTerm } from '@iz/shared/services/teacher-settings'
import { todayDateString } from '@/lib/homework-status'
import type { StudentProfileInput } from '@iz/shared/validation'

export async function createStudentAction(
  fullName: string,
  email: string | undefined,
  phone: string | undefined,
  gradeLevel: string | undefined,
  examType: string | undefined,
  lessonType: string | undefined,
  notes: string | undefined,
  /** Kayıt anında seçilen hizmetler (R7-04 §5); PASİF açılır. */
  serviceDrafts: string[] = [],
  /** Veli telefonu: Revize 3.2 S4 ile "önerilir" (zorunlu değil). */
  guardianPhone?: string,
  /** Revize 3.2 S4: veli adı, okul, dershane — yalnız öğretmen görür (198). */
  studentProfile: StudentProfileInput = {}
) {
  // Kural @iz/shared/services/teacher-students'ta; mobil aynısını kullanır.
  const { workspaceId, profile } = await getTeacherContext()
  const supabase = await createClient()
  const r = await createStudent(
    supabase,
    { workspaceId, profileId: profile.id },
    { fullName, email, phone, guardianPhone, gradeLevel, examType, lessonType, notes, ...studentProfile },
    serviceDrafts
  )
  if (r.error !== undefined) return { error: r.error }
  // İlk öğrenciyle dönem de açılır (yalnız hiç dönem yoksa). Açılamazsa
  // öğrenci yine kayıtlıdır; ödev ekranı yeniden dener.
  await ensureFirstTerm(supabase, { workspaceId, profileId: profile.id, role: 'teacher' }, todayDateString())
  revalidatePath('/teacher/students')
  // Profil yazılamadıysa öğrenci yine açıldı: uyarıyı ekran gösterir.
  if (r.warning) return { warning: r.warning, studentId: r.studentId }
  // Alanın ilk öğrencisi: sıradaki iş ödev, kitap da orada seçilir.
  const { count } = await supabase.from('students').select('id', { count: 'exact', head: true }).eq('workspace_id', workspaceId)
  redirect(count === 1 ? `/teacher/students/${r.studentId}/homework/new` : `/teacher/students/${r.studentId}`)
}

export async function updateStudentAction(
  studentId: string,
  fullName: string,
  email: string | undefined,
  phone: string | undefined,
  gradeLevel: string | undefined,
  examType: string | undefined,
  lessonType: string | undefined,
  notes: string | undefined,
  /** Veli telefonu (178): isteğe bağlı; tanımsızsa eski değer korunur. */
  guardianPhone?: string,
  studentProfile: StudentProfileInput = {}
) {
  const { workspaceId } = await getTeacherContext()
  const r = await updateStudent(await createClient(), { workspaceId }, studentId, {
    fullName,
    email,
    phone,
    guardianPhone,
    gradeLevel,
    examType,
    lessonType,
    notes,
    ...studentProfile,
  })
  if (r.error !== undefined) return { error: r.error }
  revalidatePath(`/teacher/students/${studentId}`)
  return { success: true, warning: r.warning }
}

/**
 * Kitap ata. "Ödev Verme Akışını Kısaltma" (26.11.2026) §1: varsayılan
 * durum AKTİF — kitap atanır atanmaz Ödev Ver ekranında görünür.
 * "Bekliyor" yalnız bilerek seçilirse kullanılır.
 *
 * RPC (098) atamayı yine 'pending' açar; Aktif istenirse mevcut
 * set_student_book_plan (036) ile hemen Aktif'e alınır. RPC'nin ve kolon
 * varsayılanının değişmemesi bilinçli: 098'in gerekçesi diğer yazarlar
 * (kütüphane kopyası, içe aktarma) için geçerli; karar bu akışa özgü.
 */
export async function assignBookAction(
  studentId: string,
  bookId: string,
  scopeId: string | null,
  status: 'active' | 'pending' = 'active'
): Promise<AssignResult & { undoId?: string }> {
  // Mantık @iz/shared/services/teacher-books'ta; mobil aynısını kullanır.
  const { workspaceId, activeTerm } = await getTeacherContext()
  const { supabase, ready } = await undoableClient()
  const r = await assignBook(supabase, { workspaceId, activeTermId: activeTerm?.id ?? null }, { studentId, bookId, scopeId, status })
  if (r.assignmentId) {
    revalidatePath(`/teacher/students/${studentId}`)
    revalidatePath(`/teacher/students/${studentId}/homework/new`)
    return { ...r, undoId: await ready() }
  }
  return r
}

export async function removeBookAssignmentAction(assignmentId: string, studentId: string) {
  const parsed = uuidSchema.safeParse(assignmentId)
  if (!parsed.success) return { error: firstIssue(parsed.error) }

  const { workspaceId } = await getTeacherContext()
  const supabase = await createClient()

  const { error } = await supabase
    .from('student_book_assignments')
    .update({ status: 'archived' })
    .eq('id', parsed.data)
    .eq('workspace_id', workspaceId)

  if (error) return { error: dbErrorToTr(error.message) }
  revalidatePath(`/teacher/students/${studentId}`)
  return { success: true }
}

export async function archiveStudentAction(studentId: string) {
  const { workspaceId } = await getTeacherContext()
  const r = await archiveStudent(await createClient(), { workspaceId }, studentId)
  if (r.error !== undefined) return { error: r.error }
  revalidateStudentLists()
  redirect('/teacher/students?durum=arsiv')
}

function revalidateStudentLists() {
  revalidatePath('/teacher/students')
  revalidatePath('/teacher/tasks')
  revalidatePath('/teacher', 'layout')
}

/** Arşivden aktif listeye dönüş (M1.0-01 §1.1). Kota RPC'de denetlenir. */
export async function restoreStudentAction(studentId: string) {
  const { workspaceId } = await getTeacherContext()
  const r = await restoreStudent(await createClient(), { workspaceId }, studentId)
  if (r.error !== undefined) return { error: r.error }
  revalidateStudentLists()
  return { success: true }
}

/**
 * Test öğrencisinin kalıcı silinmesi (M1.0-01 §1.1).
 *
 * Yalnız arşivdeki öğrenci ve yalnız tam adı birebir yazılarak; iki şart
 * da RPC'de (134) denetlenir. Denetim kaydını RPC silmeden ÖNCE yazar —
 * burada ayrıca logAudit çağrılmaz.
 */
export async function purgeStudentAction(studentId: string, confirmName: string) {
  const parsed = uuidSchema.safeParse(studentId)
  if (!parsed.success) return { error: firstIssue(parsed.error) }
  if (typeof confirmName !== 'string' || confirmName.length > 200) {
    return { error: 'Onay için öğrencinin adını yazın.' }
  }

  await getTeacherContext()
  const supabase = await createClient()

  const { error } = await supabase.rpc('purge_archived_student', {
    p_student_id: parsed.data,
    p_confirm_name: confirmName,
  })
  if (error) return { error: dbErrorToTr(error.message) }

  revalidateStudentLists()
  return { success: true }
}
