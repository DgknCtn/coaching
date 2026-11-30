'use server'

import { revalidatePath } from 'next/cache'
import { getStudentContext } from '@/lib/workspace'
import * as svc from '@iz/shared/services/student-mistakes'
import type { MistakeInput, QuestionLogInput } from '@/lib/mistakes/schema'

// HATA DEFTERİ — öğrenci eylemleri (161). Mantık
// @iz/shared/services/student-mistakes'ta; mobil aynı servisi kullanır.

type Result = { error?: string }

function revalidate() {
  revalidatePath('/student', 'layout')
}

async function ctx() {
  const { supabase, student, workspaceId } = await getStudentContext()
  return { db: supabase, ctx: { studentId: student.id as string, workspaceId } }
}

function after<T extends Result>(r: T): T {
  if (!r.error) revalidate()
  return r
}

export async function createMistakeAction(input: MistakeInput): Promise<Result & { id?: string }> {
  const c = await ctx()
  return after(await svc.createMistake(c.db, c.ctx, input))
}

export async function reviewMistakeAction(
  mistakeId: string,
  result: 'knew' | 'missed'
): Promise<Result & { status?: string; nextReviewOn?: string | null }> {
  const c = await ctx()
  // Tekrar oturumu bitince finishReviewAction yeniler (her kartta değil).
  return svc.reviewMistake(c.db, mistakeId, result)
}

export async function finishReviewAction(): Promise<void> {
  revalidate()
}

export async function setMistakeArchivedAction(mistakeId: string, archived: boolean): Promise<Result> {
  const c = await ctx()
  return after(await svc.setMistakeArchived(c.db, c.ctx, mistakeId, archived))
}

export async function deleteMistakeAction(mistakeId: string): Promise<Result> {
  const c = await ctx()
  return after(await svc.deleteMistake(c.db, c.ctx, mistakeId))
}

export async function logQuestionsAction(input: QuestionLogInput): Promise<Result> {
  const c = await ctx()
  return after(await svc.logQuestions(c.db, c.ctx, input))
}

export async function deleteQuestionLogAction(logId: string): Promise<Result> {
  const c = await ctx()
  return after(await svc.deleteQuestionLog(c.db, c.ctx, logId))
}
