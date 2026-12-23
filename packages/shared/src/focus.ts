import type { SupabaseClient } from '@supabase/supabase-js'
import { dbErrorToTr } from './errors'
import { istanbulDay } from './mistakes/today'

// ÇALIŞMA SAYACI (183, 202). Öğrenci başlatır ve bitirir; süre beyandır,
// teslim yerine geçmez. Bir işten başlatıldıysa o işin adı da yazılır: koç
// yalnız toplamı değil, sürenin nereye gittiğini görür. Web ve mobil ortak.

export const FOCUS_TARGET_MINUTES = 25
export const FOCUS_MAX_MINUTES = 180
/** Bundan uzun sayaç büyük olasılıkla açık unutulmuştur: süre öğrenciye sorulur. */
export const FOCUS_ASK_MINUTES = 120
export const FREE_WORK_TITLE = 'Serbest çalışma'

export interface FocusWork {
  title: string
  detail: string | null
}

/** Çalışan sayaç; cihazda durur. */
export interface RunningFocus {
  id: string
  startedAt: number
  work: FocusWork | null
  /** "Süre" türündeki kendi görevi: dakika göreve de eklenir. */
  taskId?: string
  /** Durduruldu ama gönderilemedi: süre artık akmaz, kayıt yeniden denenir. */
  stoppedMinutes?: number
}

export function parseRunning(raw: string | null): RunningFocus | null {
  if (!raw) return null
  try {
    const v = JSON.parse(raw) as RunningFocus
    return typeof v?.id === 'string' && Number.isFinite(v.startedAt) && v.startedAt > 0 ? v : null
  } catch {
    return null
  }
}

export const sameWork = (a: FocusWork | null, b: FocusWork | null) => a?.title === b?.title && a?.detail === b?.detail

const TITLE_MAX = 120
const DETAIL_MAX = 160

export function focusWork(title: string, details: (string | null | undefined)[]): FocusWork {
  const detail = details.map(d => d?.trim()).filter(Boolean).join(' · ')
  return { title: title.trim().slice(0, TITLE_MAX), detail: detail ? detail.slice(0, DETAIL_MAX) : null }
}

/** Geçen süreden kaydedilecek dakika: 1 dakikanın altı kaydedilmez, tavan 180. */
export function focusMinutes(startedAtMs: number, nowMs: number): number {
  const m = Math.floor((nowMs - startedAtMs) / 60_000)
  if (m < 1) return 0
  return Math.min(m, FOCUS_MAX_MINUTES)
}

export const looksForgotten = (startedAtMs: number, nowMs: number) => (nowMs - startedAtMs) / 60_000 > FOCUS_ASK_MINUTES

/** Kaydedilecek başlangıç. Veritabanı bir günden eski başlangıcı almaz (183): günlerce açık kalan sayaç, bildirilen süre kadar öncesinden yazılır. */
export const focusStart = (startedAtMs: number, nowMs: number, minutes: number) => (nowMs - startedAtMs > 23 * 3_600_000 ? nowMs - minutes * 60_000 : startedAtMs)

/** Sayaç yüzü: "07:05", bir saati geçince "1:02:09". */
export function formatFocusClock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(total / 3600)
  const mm = String(Math.floor((total % 3600) / 60)).padStart(2, '0')
  const ss = String(total % 60).padStart(2, '0')
  return h === 0 ? `${mm}:${ss}` : `${h}:${mm}:${ss}`
}

/** "1 sa 15 dk" / "40 dk". */
export function formatFocusMinutes(total: number): string {
  const h = Math.floor(total / 60)
  const m = total % 60
  if (h === 0) return `${m} dk`
  return m === 0 ? `${h} sa` : `${h} sa ${m} dk`
}

export interface FocusInput {
  /** İstemcide üretilir: aynı kayıt iki kez gönderilirse ikinci satır oluşmaz. */
  id?: string
  startedAt: string
  minutes: number
  work?: FocusWork | null
}

type FocusResult = { success: true; error?: undefined } | { error: string; success?: undefined }

/** 202 henüz uygulanmamış: kolon yok (PostgREST ya da Postgres kodu). */
const missingColumn = (e: { code?: string } | null) => e?.code === 'PGRST204' || e?.code === '42703'

export async function recordFocusSession(db: SupabaseClient, ctx: { studentId: string; workspaceId: string }, input: FocusInput): Promise<FocusResult> {
  if (!Number.isInteger(input.minutes) || input.minutes < 1 || input.minutes > FOCUS_MAX_MINUTES) {
    return { error: 'En az 1 dakika çalışınca kaydedilir.' }
  }
  if (Number.isNaN(Date.parse(input.startedAt))) return { error: 'Geçersiz başlangıç zamanı.' }
  const row: Record<string, unknown> = {
    ...(input.id ? { id: input.id } : {}),
    workspace_id: ctx.workspaceId,
    student_id: ctx.studentId,
    started_at: input.startedAt,
    minutes: input.minutes,
  }
  const work = input.work?.title ? focusWork(input.work.title, [input.work.detail]) : null
  let { error } = await db.from('student_focus_sessions').insert(work ? { ...row, work_title: work.title, work_detail: work.detail } : row)
  if (work && missingColumn(error)) ({ error } = await db.from('student_focus_sessions').insert(row))
  if (error && !(input.id && error.code === '23505')) return { error: dbErrorToTr(error.message) }
  return { success: true }
}

export async function deleteFocusSession(db: SupabaseClient, ctx: { studentId: string }, id: string): Promise<FocusResult> {
  const { error } = await db.from('student_focus_sessions').delete().eq('id', id).eq('student_id', ctx.studentId)
  if (error) return { error: dbErrorToTr(error.message) }
  return { success: true }
}

export interface FocusRow {
  id: string
  started_at: string
  minutes: number
  work_title?: string | null
  work_detail?: string | null
}

export interface FocusReport {
  minutes: number
  sessions: number
  activeDays: number
  /** Eskiden yeniye, boş günler 0 ile. */
  days: { date: string; minutes: number }[]
  /** En çok süre alan iş önce. */
  works: { title: string; minutes: number; sessions: number }[]
}

export function focusReport(rows: FocusRow[], today: string, windowDays: number): FocusReport {
  const end = Date.parse(`${today}T00:00:00Z`)
  const byDay = new Map(Array.from({ length: windowDays }, (_, i) => [new Date(end - (windowDays - 1 - i) * 86_400_000).toISOString().slice(0, 10), 0]))
  const byWork = new Map<string, { title: string; minutes: number; sessions: number }>()
  let minutes = 0
  let sessions = 0
  for (const r of rows) {
    const day = istanbulDay(r.started_at)
    if (!byDay.has(day)) continue
    const m = Number(r.minutes)
    byDay.set(day, byDay.get(day)! + m)
    const title = r.work_title || FREE_WORK_TITLE
    const w = byWork.get(title) ?? { title, minutes: 0, sessions: 0 }
    byWork.set(title, { title, minutes: w.minutes + m, sessions: w.sessions + 1 })
    minutes += m
    sessions += 1
  }
  const days = [...byDay].map(([date, m]) => ({ date, minutes: m }))
  return { minutes, sessions, activeDays: days.filter(d => d.minutes > 0).length, days, works: [...byWork.values()].sort((a, b) => b.minutes - a.minutes) }
}

export type FocusLoad = ({ available: true; recent: FocusRow[] } & FocusReport) | { available: false }

/** Son `windowDays` günün dökümü. Tablo yoksa (183 uygulanmamış) bölüm gizlenir. */
export async function loadFocusReport(db: SupabaseClient, studentId: string, today: string, windowDays = 7): Promise<FocusLoad> {
  // Bir gün fazladan: İstanbul günü UTC'den önce başlar; fazlası focusReport'ta elenir.
  const since = new Date(Date.parse(`${today}T00:00:00Z`) - windowDays * 86_400_000).toISOString()
  const read = (columns: string) =>
    db.from('student_focus_sessions').select(columns).eq('student_id', studentId).gte('started_at', since).order('started_at', { ascending: false }).limit(500)
  let res = await read('id, started_at, minutes, work_title, work_detail')
  if (missingColumn(res.error)) res = await read('id, started_at, minutes')
  if (res.error) return { available: false }
  const rows = (res.data ?? []) as unknown as FocusRow[]
  return { available: true, recent: rows.slice(0, 10), ...focusReport(rows, today, windowDays) }
}
