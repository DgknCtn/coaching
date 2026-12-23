'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { getTeacherContext } from '@/lib/workspace'
import { firstIssue, uuidSchema } from '@/lib/validation'
import { dbErrorToTr } from '@/lib/auth-errors'
import { logAudit } from '@/lib/audit'
import { copyLibraryBook } from '@iz/shared/services/book-library'
import { assignBook } from '@iz/shared/services/teacher-books'
import { ensureFirstTerm } from '@iz/shared/services/teacher-settings'
import { todayDateString } from '@/lib/homework-status'
import { attachAndExplain, publishHomework } from '@iz/shared/services/teacher-homework'

interface HomeworkItem {
  student_book_assignment_id: string
  book_test_id: string
  /** Revize Mini 02: açık kalem devirle plana girdi (155). */
  carry?: true
}

export async function createHomeworkBatchAction(
  workspaceId: string,
  termId: string,
  studentId: string,
  dueDate: string,
  /** Mini 05/06: yalnız öğretmenin AÇIKLAMASI; numaralı ön ek plandan gelir. */
  titleSuffix: string | undefined,
  items: HomeworkItem[],
  note?: string,
  dueAt?: string,
  /** Hedef plan (156). Boşsa yeni plan yayımlanır, doluysa plana eklenir. */
  planId?: string | null
) {
  // Mantık @iz/shared/services/teacher-homework'te; mobil aynısını kullanır.
  const { workspaceId: sessionWorkspaceId } = await getTeacherContext()
  const supabase = await createClient()
  // Alanın ilk ödevi mi: yayımdan sonra "ilk haftası hazır" ekranı açılır.
  const { count } = await supabase
    .from('homework_batches')
    .select('id', { count: 'exact', head: true })
    .eq('workspace_id', sessionWorkspaceId)
  const result = await publishHomework(supabase, sessionWorkspaceId, {
    workspaceId,
    termId,
    studentId,
    dueDate,
    titleSuffix,
    items,
    note,
    dueAt,
    planId,
  })
  if (result.success) {
    revalidatePath(`/teacher/students/${studentId}`)
    revalidatePath(`/teacher/students/${studentId}/haftalik-akis`)
    revalidatePath('/teacher')
  }
  return { ...result, first: count === 0 }
}

/**
 * Yalnız bağlamayı yeniden dener; YENİ ÖDEV OLUŞTURMAZ (B06).
 */
export async function retryAttachBatchToFlowAction(studentId: string, batchId: string) {
  const parsedBatch = uuidSchema.safeParse(batchId)
  const parsedStudent = uuidSchema.safeParse(studentId)
  if (!parsedBatch.success) return { error: firstIssue(parsedBatch.error) }
  if (!parsedStudent.success) return { error: firstIssue(parsedStudent.error) }

  // Oturum kontrolü; yetki RPC'nin içinde de doğrulanıyor.
  await getTeacherContext()
  const supabase = await createClient()
  const result = await attachAndExplain(supabase, parsedBatch.data)
  if (result.failed) return { error: 'Bağlama yine başarısız oldu. Biraz sonra tekrar deneyin.' }

  revalidatePath(`/teacher/students/${parsedStudent.data}`)
  revalidatePath(`/teacher/students/${parsedStudent.data}/haftalik-akis`)
  revalidatePath('/teacher')
  return { success: true, flowWarning: result.warning }
}

// ============================================================
// HAFTA GEÇİŞİ — İz V2 R04
//
// "Yeni haftaya geçilecekse Ödev Planlama'dan ayrılmadan küçük bir onayla
// önceki haftayı kapatma ve yeni haftaya yayınlama yapılabilsin. Yeni
// haftaya aktarılacak açık işler ayrıca seçilsin."
//
// Kapatma AYRI çağrılmaz: open_weekly_flow açık haftayı aynı işlemde
// kapatıp fotoğrafını çeker (077) — iki çağrı arasında hata çıkarsa
// öğrenci haftasız kalırdı. Seçilen açık işler ardından carry ile yeni
// haftaya kopyalanır (152). Ödevin kendisini yayınlamak istemcinin
// mevcut yolundan devam eder; yeni hafta artık aktif olduğu için parti
// ve görevler oraya bağlanır.
// ============================================================

const startWeekSchema = z.object({
  studentId: uuidSchema,
  dueAt: z.string().min(1, 'Son teslim gerekli.'),
  dueSource: z.enum(['anchor', 'custom']),
  anchorServiceId: uuidSchema.nullable(),
  carryItemIds: z.array(uuidSchema).max(500),
  /** Seçilen açık akademik görevler (153). */
  carryTaskIds: z.array(uuidSchema).max(500).default([]),
})

export async function startNewWeekAction(input: z.input<typeof startWeekSchema>) {
  const parsed = startWeekSchema.safeParse(input)
  if (!parsed.success) return { error: firstIssue(parsed.error) }
  const v = parsed.data

  const dueAt = new Date(v.dueAt)
  const now = new Date()
  if (Number.isNaN(dueAt.getTime()) || dueAt <= now) {
    return { error: 'Yeni haftanın son teslimi ileri bir tarih olmalı.' }
  }

  const { workspaceId } = await getTeacherContext()
  const supabase = await createClient()

  const { data: flowId, error } = await supabase.rpc('open_weekly_flow', {
    p_student_id: v.studentId,
    p_starts_at: now.toISOString(),
    p_due_at: dueAt.toISOString(),
    p_due_source: v.dueSource,
    p_anchor_service_id: v.anchorServiceId,
  })
  if (error) return { error: dbErrorToTr(error.message) }

  let carried = 0
  let carryError: string | null = null
  if (v.carryItemIds.length > 0) {
    const carry = await supabase.rpc('carry_homework_items', {
      p_item_ids: v.carryItemIds,
      p_target: 'current',
    })
    // Hafta açıldı; devir düşerse yayın durmaz ama öğretmene söylenir.
    if (carry.error) carryError = dbErrorToTr(carry.error.message)
    else carried = Number((carry.data as { carried?: number } | null)?.carried ?? 0)
  }

  let carriedTasks = 0
  if (v.carryTaskIds.length > 0) {
    const carry = await supabase.rpc('carry_academic_tasks', { p_task_ids: v.carryTaskIds })
    if (carry.error) {
      const msg = dbErrorToTr(carry.error.message)
      carryError = carryError ? `${carryError} · ${msg}` : msg
    } else {
      carriedTasks = Number((carry.data as { carried?: number } | null)?.carried ?? 0)
    }
  }

  await logAudit(supabase, {
    workspaceId,
    action: 'weekly_flow.transition',
    entityType: 'student',
    entityId: v.studentId,
    detail: {
      flowId,
      dueAt: v.dueAt,
      carryItemIds: v.carryItemIds,
      carried,
      carryTaskIds: v.carryTaskIds,
      carriedTasks,
    },
  })

  revalidatePath(`/teacher/students/${v.studentId}`, 'layout')
  revalidatePath('/teacher')
  revalidatePath('/student/haftam')
  return { success: true, flowId: flowId as string, carried, carriedTasks, carryError }
}

// ============================================================
// PLANI KOPYALA (Feature Showcase PRD 10.4 · Faz 2a)
//
// Görevler: geçen planın akademik görevleri TASLAK olarak kopyalanır
// (createTasksBulkAction) — sepete düşer, yayın öğretmenin onayıyla.
// Kitap kalemleri: KOPYALANMAZ; hangi kitaptan hangi birimlerin verildiği
// döner, istemci aynı kitapta "devamını" önerir (lib/plan-copy.ts).
// Hiçbir şey yayımlanmaz, hiçbir ödev oluşmaz.
// ============================================================

export async function copyPlanAction(
  studentId: string,
  planId: string
): Promise<{ error?: string; tasksCopied?: number; books?: { bookId: string; testIds: string[] }[] }> {
  if (!uuidSchema.safeParse(studentId).success || !uuidSchema.safeParse(planId).success) {
    return { error: 'Geçersiz plan.' }
  }
  const { workspaceId } = await getTeacherContext()
  const supabase = await createClient()

  const { data: plan } = await supabase
    .from('homework_plans')
    .select('id')
    .eq('id', planId)
    .eq('student_id', studentId)
    .eq('workspace_id', workspaceId)
    .maybeSingle()
  if (!plan) return { error: 'Plan bulunamadı.' }

  const [{ data: tasks, error: taskError }, { data: items, error: itemError }] = await Promise.all([
    supabase
      .from('academic_tasks')
      .select('scope_id, kind, title, target_minutes, academic_task_checklist_items(title, order_index)')
      .eq('plan_id', planId)
      .eq('student_id', studentId)
      .order('created_at'),
    supabase
      .from('homework_items')
      .select('book_id, book_test_id, homework_batches!inner(plan_id)')
      .eq('homework_batches.plan_id', planId),
  ])
  if (taskError || itemError) return { error: dbErrorToTr((taskError ?? itemError)!.message) }

  type TaskRow = {
    scope_id: string
    kind: 'gorev' | 'checklist' | 'sure'
    title: string
    target_minutes: number | null
    academic_task_checklist_items: { title: string; order_index: number }[] | null
  }
  const rows = ((tasks ?? []) as TaskRow[]).map(t => ({
    scopeId: t.scope_id,
    kind: t.kind,
    title: t.title,
    targetMinutes: t.target_minutes,
    checklist: [...(t.academic_task_checklist_items ?? [])].sort((a, b) => a.order_index - b.order_index).map(c => c.title),
  }))

  let tasksCopied = 0
  if (rows.length > 0) {
    const { createTasksBulkAction } = await import('../../dersler/actions')
    const created = await createTasksBulkAction(studentId, rows)
    if (created.error) return { error: created.error, tasksCopied: created.created ?? 0 }
    tasksCopied = created.created ?? 0
  }

  const byBook = new Map<string, string[]>()
  for (const it of (items ?? []) as { book_id: string; book_test_id: string }[]) {
    const list = byBook.get(it.book_id) ?? []
    list.push(it.book_test_id)
    byBook.set(it.book_id, list)
  }

  revalidatePath(`/teacher/students/${studentId}/homework/new`)
  return { tasksCopied, books: [...byBook].map(([bookId, testIds]) => ({ bookId, testIds })) }
}

/** İlk kitap: gerekirse kütüphaneden kopyalar, dönemi açar, öğrenciye atar. */
export async function pickFirstBookAction(studentId: string, bookId: string, library: boolean): Promise<{ error?: string }> {
  if (!uuidSchema.safeParse(studentId).success || !uuidSchema.safeParse(bookId).success) return { error: 'Kitap seçilemedi.' }
  const { workspaceId, profile } = await getTeacherContext()
  const supabase = await createClient()
  let id = bookId
  if (library) {
    const copy = await copyLibraryBook(supabase, workspaceId, bookId)
    if (copy.error !== undefined) return { error: copy.error }
    id = copy.bookId
  }
  const term = await ensureFirstTerm(supabase, { workspaceId, profileId: profile.id, role: 'teacher' }, todayDateString())
  if (term.error) return { error: term.error }
  const r = await assignBook(supabase, { workspaceId }, { studentId, bookId: id, scopeId: null })
  if (r.error) return { error: r.error }
  revalidatePath(`/teacher/students/${studentId}`, 'layout')
  return {}
}
