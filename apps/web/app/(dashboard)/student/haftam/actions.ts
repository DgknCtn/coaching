'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { getStudentContext } from '@/lib/workspace'
import * as haftam from '@iz/shared/services/student-haftam'
import { deleteFocusSession, recordFocusSession, type FocusInput } from '@iz/shared/focus'

// ÖĞRENCİNİN GÜNLÜK DAĞITIMI VE HAFTAM V2 (R7-06.03, R8).
//
// Mantık @iz/shared/services/student-haftam'da; mobil aynı servisi
// kullanır. Burada yalnız oturum, öğrenci bağlamı ve sayfa yenileme.
// Çalışma alanı istemciden alınmaz, getStudentContext()'ten gelir.

async function ctx() {
  const { student, workspaceId } = await getStudentContext()
  return { db: await createClient(), ctx: { studentId: student.id as string, workspaceId } }
}

function done<T extends haftam.HaftamResult>(result: T): T {
  if (result.success) {
    revalidatePath('/student/haftam')
    revalidatePath('/student')
  }
  return result
}

export async function setPlanDateAction(homeworkItemId: string, date: string | null) {
  const c = await ctx()
  return done(await haftam.setPlanDate(c.db, c.ctx, homeworkItemId, date))
}

export async function setPlanDatesAction(homeworkItemIds: string[], date: string | null) {
  const c = await ctx()
  return done(await haftam.setPlanDates(c.db, c.ctx, homeworkItemIds, date))
}

export async function submitWorkItemsAction(homeworkItemIds: string[], studiedOn?: string) {
  const c = await ctx()
  return done(await haftam.submitWorkItems(c.db, homeworkItemIds, studiedOn))
}

export async function revertWorkItemsAction(homeworkItemIds: string[]) {
  const c = await ctx()
  return done(await haftam.revertWorkItems(c.db, homeworkItemIds))
}

export async function setDayNoteAction(date: string, text: string) {
  const c = await ctx()
  return done(await haftam.setDayNote(c.db, c.ctx, date, text))
}

export async function setItemNoteAction(homeworkItemId: string, text: string) {
  const c = await ctx()
  return done(await haftam.setItemNote(c.db, c.ctx, homeworkItemId, text))
}

export async function addPersonalItemAction(date: string, title: string) {
  const c = await ctx()
  return done(await haftam.addPersonalItem(c.db, c.ctx, date, title))
}

export async function togglePersonalItemAction(itemId: string, isDone: boolean) {
  const c = await ctx()
  return done(await haftam.togglePersonalItem(c.db, c.ctx, itemId, isDone))
}

export async function deletePersonalItemAction(itemId: string) {
  const c = await ctx()
  return done(await haftam.deletePersonalItem(c.db, c.ctx, itemId))
}

export async function setTaskPlanDateAction(taskId: string, date: string | null) {
  const c = await ctx()
  return done(await haftam.setTaskPlanDate(c.db, c.ctx, taskId, date))
}

export async function setTaskDoneAction(taskId: string, isDone: boolean) {
  const c = await ctx()
  return done(await haftam.setTaskDone(c.db, taskId, isDone))
}

export async function toggleChecklistItemAction(itemId: string, isDone: boolean) {
  const c = await ctx()
  return done(await haftam.toggleChecklistItem(c.db, itemId, isDone))
}

export async function setTaskMinutesAction(taskId: string, minutes: number) {
  const c = await ctx()
  return done(await haftam.setTaskMinutes(c.db, taskId, minutes))
}

export async function addOwnTaskAction(input: Parameters<typeof haftam.addOwnTask>[2]) {
  const c = await ctx()
  return done(await haftam.addOwnTask(c.db, c.ctx, input))
}

export async function updateOwnTaskAction(taskId: string, title: string) {
  const c = await ctx()
  return done(await haftam.updateOwnTask(c.db, taskId, title))
}

export async function deleteOwnTaskAction(taskId: string) {
  const c = await ctx()
  return done(await haftam.deleteOwnTask(c.db, taskId))
}

// ÇALIŞMA SAYACI (183, 202). Süreyi istemci ölçer; veritabanı 1–180 dk ve
// başlangıç zamanını sınırlar. "Süre" görevinden başlatıldıysa dakika göreve
// de eklenir; ekleme başarısızsa süre kaydı yine durur.
export async function recordFocusAction(input: FocusInput & { taskId?: string }) {
  const c = await ctx()
  const result = await recordFocusSession(c.db, c.ctx, input)
  if (result.success) {
    if (input.taskId) await haftam.addTaskMinutes(c.db, input.taskId, input.minutes)
    revalidatePath('/student/haftam')
  }
  return result
}

export async function deleteFocusAction(input: { id: string; minutes: number; taskId?: string }) {
  const c = await ctx()
  const result = await deleteFocusSession(c.db, c.ctx, input.id)
  if (result.success) {
    if (input.taskId) await haftam.addTaskMinutes(c.db, input.taskId, -input.minutes)
    revalidatePath('/student/haftam')
  }
  return result
}
