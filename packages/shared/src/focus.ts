import type { SupabaseClient } from '@supabase/supabase-js'
import { dbErrorToTr } from './errors'

// ODAK ZAMANLAYICISI (183, İnceleme raporu §5.1-5). Öğrenci başlatır ve
// bitirir; süre beyandır, teslim yerine geçmez. Web ve mobil ortak.

export const FOCUS_TARGET_MINUTES = 25
export const FOCUS_MAX_MINUTES = 180

/** Geçen süreden kaydedilecek dakika: 1 dakikanın altı kaydedilmez, tavan 180. */
export function focusMinutes(startedAtMs: number, nowMs: number): number {
  const m = Math.floor((nowMs - startedAtMs) / 60_000)
  if (m < 1) return 0
  return Math.min(m, FOCUS_MAX_MINUTES)
}

/** "1 sa 15 dk" / "40 dk". */
export function formatFocusMinutes(total: number): string {
  const h = Math.floor(total / 60)
  const m = total % 60
  if (h === 0) return `${m} dk`
  return m === 0 ? `${h} sa` : `${h} sa ${m} dk`
}

export async function recordFocusSession(
  db: SupabaseClient,
  ctx: { studentId: string; workspaceId: string },
  input: { startedAt: string; minutes: number }
): Promise<{ success: true; error?: undefined } | { error: string; success?: undefined }> {
  if (!Number.isInteger(input.minutes) || input.minutes < 1 || input.minutes > FOCUS_MAX_MINUTES) {
    return { error: 'En az 1 dakika çalışınca kaydedilir.' }
  }
  if (Number.isNaN(Date.parse(input.startedAt))) return { error: 'Geçersiz başlangıç zamanı.' }
  const { error } = await db.from('student_focus_sessions').insert({
    workspace_id: ctx.workspaceId,
    student_id: ctx.studentId,
    started_at: input.startedAt,
    minutes: input.minutes,
  })
  if (error) return { error: dbErrorToTr(error.message) }
  return { success: true }
}

export type FocusSummary = { available: true; minutes: number; sessions: number } | { available: false }

/** `since` sonrasındaki toplam. Tablo yoksa (183 uygulanmamış) bölüm gizlenir. */
export async function loadFocusSummary(db: SupabaseClient, studentId: string, since: Date): Promise<FocusSummary> {
  const { data, error } = await db
    .from('student_focus_sessions')
    .select('minutes')
    .eq('student_id', studentId)
    .gte('started_at', since.toISOString())
  if (error) return { available: false }
  const rows = (data ?? []) as { minutes: number }[]
  return { available: true, minutes: rows.reduce((s, r) => s + Number(r.minutes), 0), sessions: rows.length }
}
