'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { getTeacherContext } from '@/lib/workspace'
import * as svc from '@iz/shared/services/student-exams'
import * as mockSvc from '@iz/shared/services/mock-exams'

// OKUL SINAVLARI — mantık @iz/shared/services/student-exams'ta (İz Revize
// 3.0). Burada yalnız oturum ve sayfa yenileme.

const path = (studentId: string) => `/teacher/students/${studentId}/sinavlar`

export async function createExamAction(input: Parameters<typeof svc.createExam>[2]) {
  const { workspaceId, profile } = await getTeacherContext()
  const r = await svc.createExam(await createClient(), { workspaceId, profileId: profile.id as string }, input)
  if (r.success) revalidatePath(path(input.studentId), 'layout')
  return r
}

export async function setExamScopeAction(studentId: string, examId: string, topicIds: string[]) {
  const { workspaceId } = await getTeacherContext()
  const r = await svc.setExamScope(await createClient(), workspaceId, examId, topicIds)
  if (r.success) revalidatePath(path(studentId))
  return r
}

export async function saveExamResultAction(studentId: string, input: svc.ExamResultInput) {
  const { workspaceId } = await getTeacherContext()
  const r = await svc.saveExamResult(await createClient(), workspaceId, input)
  if (r.success) revalidatePath(path(studentId))
  return r
}

export async function deleteExamAction(studentId: string, examId: string) {
  await getTeacherContext()
  const r = await svc.deleteExam(await createClient(), examId)
  if (r.success) revalidatePath(path(studentId), 'layout')
  return r
}

/** Ekli dosyayı 10 dakikalık imzalı bağlantıyla açar (alan özel; 174). */
export async function examFileUrlAction(filePath: string): Promise<{ url?: string; error?: string }> {
  await getTeacherContext()
  const { data, error } = await (await createClient()).storage.from('exam-files').createSignedUrl(filePath, 600)
  if (error || !data) return { error: 'Dosya açılamadı.' }
  return { url: data.signedUrl }
}

// DENEME SINAVI (181, S4-1) — mantık @iz/shared/services/mock-exams'ta.

export async function createMockExamAction(input: mockSvc.MockExamInputArg) {
  const { workspaceId, profile } = await getTeacherContext()
  const r = await mockSvc.createMockExam(await createClient(), { workspaceId, profileId: profile.id as string }, input)
  if (r.success) revalidatePath(path(input.studentId))
  return r
}

export async function deleteMockExamAction(studentId: string, examId: string) {
  await getTeacherContext()
  const r = await mockSvc.deleteMockExam(await createClient(), examId)
  if (r.success) revalidatePath(path(studentId))
  return r
}

/** Sınavın resmî müfredat temaları (188). */
export async function setExamThemesAction(studentId: string, examId: string, themeIds: string[]) {
  const { workspaceId } = await getTeacherContext()
  const r = await svc.setExamThemes(await createClient(), workspaceId, examId, themeIds)
  if (r.success) revalidatePath(path(studentId))
  return r
}
