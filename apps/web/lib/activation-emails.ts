import { calendarDaysBetween } from './reminders'

// AKTİVASYON E-POSTALARI (İnceleme raporu §6.4, S3-4, 06.12.2026).
//
// Deneme hesabı açan koçun ilk haftasında, alanın GERÇEK durumuna göre
// bir sonraki adımı hatırlatan üç ileti. Zamana göre değil duruma göre:
// öğrencisini 1. gün eklemiş koça "ilk öğrencini ekle" gitmez.
//
//   1. gün+  öğrenci yok             → İlk öğrencini ekle
//   2. gün+  öğrenci var, ödev yok   → İlk ödevi ver
//   3. gün+  ödev var, veli yok      → Veli bağlantısını gönder
//
// Her tür alan başına BİR KEZ gider (tekillik anahtarında gün yok).
// Günde en fazla bir ileti: sıra yukarıdaki gibi, ilk eksik adım. Aynı gün
// deneme hatırlatması varsa o kazanır (cron'da).
//
// İlk hafta dışında sessiz: aylar önce açılıp terk edilmiş hesaba ileti
// gitmez. Deneme 7 gün (176) olduğundan pencere de 7 gün.

export type ActivationKind = 'activation_student' | 'activation_homework' | 'activation_parent'

export const ACTIVATION_WINDOW_DAYS = 7

export interface ActivationWorkspace {
  workspaceId: string
  plan: string
  status: string
  isLibrary: boolean
  createdAt: string
  students: number
  homeworkBatches: number
  /** Veli daveti (her durumda) ya da veli bağı sayısı. */
  parentLinks: number
}

export interface Activation {
  kind: ActivationKind
  dedupeKey: string
}

export function activationFor(w: ActivationWorkspace, now: Date = new Date()): Activation | null {
  if (w.isLibrary || w.status !== 'active' || w.plan !== 'trial') return null

  const created = new Date(w.createdAt)
  if (Number.isNaN(created.getTime())) return null
  const day = calendarDaysBetween(created, now)
  if (day < 1 || day > ACTIVATION_WINDOW_DAYS) return null

  let kind: ActivationKind | null = null
  if (w.students === 0) kind = 'activation_student'
  else if (w.homeworkBatches === 0) kind = day >= 2 ? 'activation_homework' : null
  else if (w.parentLinks === 0) kind = day >= 3 ? 'activation_parent' : null

  return kind ? { kind, dedupeKey: `${kind}:${w.workspaceId}` } : null
}
