import 'server-only'

import { createHmac } from 'node:crypto'
import { deriveBatchState, type DeriveBatchStateInput } from '@/lib/homework-status'
import { istanbulDay } from '@/lib/reminders'
import { timingSafeEqual } from '@/lib/cron-auth'

// VELİ HAFTALIK ÖZETİ (İnceleme raporu §5.1-3, PRD 10.10; 182).
//
// Pazar sabahı (İstanbul) günlük cron'da, bağlı her öğrenci için veliye
// tek ileti: bu hafta teslim tarihi gelen ödevler, onay bekleyenler,
// geciken ödevler ve sıradaki ders. Seçim ve sayım burada, saf;
// gönderim app/api/cron/hatirlatmalar'da.
//
// AÇMA ANAHTARI: PARENT_WEEKLY_EMAIL=1 olmadan hiçbir ileti gitmez.
// Veliye giden ilk otomatik ileti; açma kararı ürün sahibinde.
//
// ABONELİKTEN ÇIKMA: iletideki bağlantı imzalı (profil kimliği + HMAC).
// Oturum istemez: veli e-postadan tek tıkla kapatabilmeli.

export const PARENT_WEEKLY_EVENT = 'parent_weekly'
export const PARENT_WEEKLY_KIND = 'parent_weekly'

export function parentWeeklyEnabled(): boolean {
  return process.env.PARENT_WEEKLY_EMAIL?.trim() === '1'
}

/** İstanbul takviminde Pazar mı? */
export function isWeeklyDay(now: Date): boolean {
  return new Date(`${istanbulDay(now)}T12:00:00Z`).getUTCDay() === 0
}

/** Haftanın ilk ve son günü (İstanbul, dahil): son 7 gün. */
export function weekWindow(now: Date): { from: string; to: string } {
  return { from: istanbulDay(new Date(now.getTime() - 6 * 86_400_000)), to: istanbulDay(now) }
}

export function parentWeeklyDedupeKey(parentId: string, studentId: string, now: Date): string {
  return `${PARENT_WEEKLY_KIND}:${parentId}:${studentId}:${istanbulDay(now)}`
}

export interface WeeklyBatch {
  due_date: string
  homework_items: DeriveBatchStateInput['items']
}

export interface WeekSummary {
  /** Teslim tarihi bu haftaya düşen ödev grubu. */
  dueThisWeek: number
  /** Bunlardan öğretmenin onayladığı. */
  completed: number
  /** Bunlardan öğrencinin teslim ettiği, onay bekleyen. */
  pendingApproval: number
  /** Tarihi geçmiş, hâlâ açık ödev grubu (hafta sınırı yok). */
  overdue: number
}

export function summarizeWeek(batches: WeeklyBatch[], now: Date): WeekSummary {
  const { from, to } = weekWindow(now)
  const out: WeekSummary = { dueThisWeek: 0, completed: 0, pendingApproval: 0, overdue: 0 }
  for (const b of batches) {
    const state = deriveBatchState({ items: b.homework_items, dueDate: b.due_date, today: now })
    if (state === 'overdue') out.overdue++
    if (b.due_date >= from && b.due_date <= to) {
      out.dueThisWeek++
      if (state === 'completed') out.completed++
      else if (state === 'pending_approval') out.pendingApproval++
    }
  }
  return out
}

/**
 * Haftalık özetin PUSH metni (194 kuralı: kilit ekranında soyadı yok,
 * yalnız ilk ad). Ayrıntı uygulamada; buraya sayılar sığar.
 */
export function parentWeeklyPush(studentFullName: string, s: WeekSummary): { title: string; body: string } {
  const first = studentFullName.trim().split(/\s+/)[0] || 'Öğrenci'
  const parts: string[] = []
  if (s.dueThisWeek > 0) {
    parts.push(`bu hafta ${s.dueThisWeek} ödevden ${s.completed} tanesi tamamlandı`)
    if (s.pendingApproval > 0) parts.push(`${s.pendingApproval} tanesi onay bekliyor`)
  }
  if (s.overdue > 0) parts.push(`${s.overdue} gecikmiş ödev var`)
  const body = parts.length ? `${first}: ${parts.join(', ')}.` : `${first}: bu hafta teslimi olan ödev yok; sıradaki ders yaklaşıyor.`
  return { title: 'Haftalık özet', body }
}

/** Haftada hiç ödev ve yaklaşan ders yoksa ileti gönderilmez: boş özet gürültüdür. */
export function worthSending(summary: WeekSummary, nextSessionAt: string | null): boolean {
  return summary.dueThisWeek > 0 || summary.overdue > 0 || nextSessionAt !== null
}

// ------------------------------------------------------------
// İmzalı abonelikten çıkma bağlantısı
// ------------------------------------------------------------

function secret(): string {
  // Ayrı bir anahtar tanımlanmadıysa CRON_SECRET'ten türetilir; o da
  // yoksa imza üretilemez ve ileti gönderilmez (çağıran denetler).
  return process.env.PARENT_EMAIL_SECRET?.trim() || process.env.CRON_SECRET?.trim() || ''
}

export function unsubscribeToken(profileId: string): string | null {
  const key = secret()
  if (!key) return null
  return createHmac('sha256', key).update(`unsub:${PARENT_WEEKLY_EVENT}:${profileId}`).digest('base64url')
}

export function verifyUnsubscribeToken(profileId: string, token: string): boolean {
  const expected = unsubscribeToken(profileId)
  return expected !== null && timingSafeEqual(expected, token)
}

export function unsubscribePath(profileId: string): string | null {
  const token = unsubscribeToken(profileId)
  return token ? `/bildirim-iptal?p=${encodeURIComponent(profileId)}&t=${encodeURIComponent(token)}` : null
}
