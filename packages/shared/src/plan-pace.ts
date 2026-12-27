// Plan-hızı (pace) hesaplaması: bir kitap atamasının hedef tarihine göre
// öğrencinin plan çizgisinin önünde mi, gerisinde mi, yoksa tam uyumlu mu
// olduğunu hesaplar ve TEK, merkezi bir yerden Türkçe ifade üretir.
//
// Kural: Bu modül, "önde/uyumlu/geride" karşılaştırmasını yapan TEK yerdir.
// Başka hiçbir dosya kendi kıyaslama metnini üretmemeli — hepsi buradaki
// `phrase` alanını olduğu gibi kullanmalı. Asla "kötüsün/yetersizsin/çok
// geridesin" gibi yargılayıcı ifadeler üretilmez; sadece aşağıdaki nötr/
// pozitif şablonlar kullanılır.

import { formatTempo, formatUnitCount, unitLabel } from './unit-labels'
import type { UnitMode } from './unit-labels'
import { localDateString } from './homework-status'

export type PhraseKey = 'ahead' | 'on_track' | 'behind' | 'no_target' | 'not_started'

export interface PlanPaceInput {
  startDate: string | null // ISO date (YYYY-MM-DD), student_book_assignments.start_date
  targetEndDate: string | null // ISO date, student_book_assignments.target_end_date
  totalUnits: number // total_tests (sayfa takipli kitapta birim = fiziksel sayfa, 022)
  /** Kitabın takip türü — yalnız ETİKET için (R6-01). Matematiği etkilemez. */
  trackingMode?: UnitMode
  completedUnits: number // completed_tests (sadece onaylanmış/tamamlanmış birimler)
  /** Kitap atanmadan önce yapılmış birimler (completedUnits'in içinde). Bitmiş
   *  sayılır; geride/ileride hesabına ve başlangıç temposuna girmez. */
  previouslyCompleted?: number
  today?: Date // test edilebilirlik için enjekte edilebilir
}

export interface PlanPaceResult {
  delta: number // pozitif: önde, negatif: geride, 0: tam uyumlu
  expectedCompletedUnits: number
  phraseKey: PhraseKey
  phrase: string
  /**
   * Liste hücresi için kısa biçim — EK-07: "10 sayfa önde", "59 test geride",
   * "Plan çizgisinde". Hesaplanamayan farkta (hedef yok, plan başlamadı,
   * kapsam boş) null: fark sıfır gibi gösterilmez.
   */
  shortPhrase: string | null
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n))
}

export function calculatePlanPace(input: PlanPaceInput): PlanPaceResult {
  const { startDate, targetEndDate, totalUnits, completedUnits } = input
  const today = input.today ?? new Date()

  if (!targetEndDate) {
    return {
      delta: 0,
      expectedCompletedUnits: 0,
      phraseKey: 'no_target',
      phrase: 'Bu kitap için henüz bir hedef tarih belirlenmemiş.',
      shortPhrase: null,
    }
  }

  const target = new Date(targetEndDate)
  const start = startDate ? new Date(startDate) : target

  if (today < start) {
    return {
      delta: 0,
      expectedCompletedUnits: 0,
      phraseKey: 'not_started',
      phrase: 'Bu kitap için plan henüz başlamadı.',
      shortPhrase: null,
    }
  }

  const totalDurationMs = target.getTime() - start.getTime()
  const elapsedMs = today.getTime() - start.getTime()
  const elapsedFraction = totalDurationMs > 0 ? clamp(elapsedMs / totalDurationMs, 0, 1) : 1

  const previous = clamp(input.previouslyCompleted ?? 0, 0, Math.min(completedUnits, totalUnits))
  const expectedCompletedUnits = previous + Math.round(elapsedFraction * (totalUnits - previous))
  const delta = completedUnits - expectedCompletedUnits

  const unit = unitLabel(input.trackingMode)
  // Kapsam boşsa beklenen de 0 çıkar ve "plan çizgisinde" yanıltıcı olur.
  const measurable = totalUnits > 0

  if (delta > 0) {
    return {
      delta,
      expectedCompletedUnits,
      phraseKey: 'ahead',
      phrase: `Plan çizgisinin ${delta} ${unit} önündesin.`,
      shortPhrase: `${delta} ${unit} önde`,
    }
  }

  if (delta < 0) {
    return {
      delta,
      expectedCompletedUnits,
      phraseKey: 'behind',
      phrase: `Plan çizgisinin ${Math.abs(delta)} ${unit} gerisindesin.`,
      shortPhrase: `${Math.abs(delta)} ${unit} geride`,
    }
  }

  return {
    delta: 0,
    expectedCompletedUnits,
    phraseKey: 'on_track',
    phrase: 'Planla tam uyumlusun.',
    shortPhrase: measurable ? 'Plan çizgisinde' : null,
  }
}

// ============================================================
// Haftalık tempo göstergeleri (R3 v2 §4)
//
// Amaç yalnız "yüzde kaç bitti" değil; öğrencinin hedef tarihe göre nerede
// olduğunu ve bugün hangi tempoya ihtiyaç duyduğunu sade biçimde göstermek.
// Yukarıdaki calculatePlanPace ile aynı girdilerden beslenir; ikisi de aynı
// start/target tarihlerini ve onaylı tamamlanma sayısını kullanır.
// ============================================================

export interface PlanTempoInput {
  startDate: string | null
  targetEndDate: string | null
  /** Kitabın takip türü — yalnız ETİKET için (R6-01). Matematiği etkilemez. */
  trackingMode?: UnitMode
  /** Takip edilen toplam birim (T): test kitabında test, sayfa kitabında sayfa. */
  totalUnits: number
  /** Eğitmen onaylı tamamlanan birim (C). */
  completedUnits: number
  /** bk. PlanPaceInput.previouslyCompleted */
  previouslyCompleted?: number
  today?: Date
}

export interface PlanTempoResult {
  totalUnits: number // T
  completedUnits: number // C
  remainingUnits: number // R = T - C
  totalWeeks: number | null // yalnız gösterim (yuvarlanmış)
  remainingWeeks: number | null // yalnız gösterim (yuvarlanmış)
  /** T / W — başlangıçta gerekli ortalama tempo. */
  initialPacePerWeek: number | null
  /** R / Wr — bugünkü durumda hedefe yetişmek için gereken ortalama. */
  requiredPacePerWeek: number | null
  completionPercentage: number
  /** Hedef tarih geçmiş veya bu hafta doluyorsa true; bu durumda
   *  requiredPacePerWeek "kalan işin tamamı" anlamına gelir. */
  isTargetReached: boolean
}

const MS_PER_WEEK = 7 * 24 * 60 * 60 * 1000

function weeksBetween(from: Date, to: Date): number {
  return (to.getTime() - from.getTime()) / MS_PER_WEEK
}

/** Tempo böleni: HAM hafta (gün / 7), yuvarlanmaz. Yalnız bir haftadan kısa
 *  süre bir hafta sayılır; yoksa son iki günde kalan 10 sayfa "35 sayfa/hafta"
 *  olurdu, kalan işten büyük tempo anlamsız. */
const paceWeeks = (raw: number) => Math.max(1, raw)

/** Ekranda yazan hafta sayısı; tempo hesabında KULLANILMAZ. */
const shownWeeks = (raw: number) => Math.max(1, Math.round(raw))

export function calculatePlanTempo(input: PlanTempoInput): PlanTempoResult {
  const { startDate, targetEndDate } = input
  const today = input.today ?? new Date()

  const totalUnits = Math.max(0, input.totalUnits)
  const completedUnits = Math.max(0, Math.min(input.completedUnits, totalUnits))
  const remainingUnits = totalUnits - completedUnits
  const completionPercentage =
    totalUnits === 0 ? 0 : Math.round((completedUnits / totalUnits) * 100)

  const base: PlanTempoResult = {
    totalUnits,
    completedUnits,
    remainingUnits,
    totalWeeks: null,
    remainingWeeks: null,
    initialPacePerWeek: null,
    requiredPacePerWeek: null,
    completionPercentage,
    isTargetReached: false,
  }

  if (!targetEndDate) return base

  const target = new Date(targetEndDate)
  const start = startDate ? new Date(startDate) : null
  const previous = Math.max(0, Math.min(input.previouslyCompleted ?? 0, completedUnits))

  const rawTotal = start ? weeksBetween(start, target) : null
  // GÜN başından ölçülür: aynı gün sabah ve akşam aynı tempo yazar.
  const rawRemaining = weeksBetween(new Date(localDateString(today)), target)
  const isTargetReached = rawRemaining <= 0

  return {
    ...base,
    totalWeeks: rawTotal === null ? null : shownWeeks(rawTotal),
    remainingWeeks: isTargetReached ? 0 : shownWeeks(rawRemaining),
    initialPacePerWeek:
      rawTotal === null ? null : roundTempo((totalUnits - previous) / paceWeeks(rawTotal)),
    requiredPacePerWeek: isTargetReached
      ? remainingUnits
      : roundTempo(remainingUnits / paceWeeks(rawRemaining)),
    isTargetReached,
  }
}

/** Tempo göstergeleri bir ondalık basamakla gösterilir (ör. 4,7 test/hafta). */
function roundTempo(value: number): number {
  return Math.round(value * 10) / 10
}

/**
 * Velinin gördüğü tek cümlelik tempo (web ParentTempoRow ve mobil aynı).
 * Hedef tarihi yoksa tempo uydurulmaz; yalnız kalan miktar söylenir.
 */
export function parentTempoSentence(input: {
  startDate: string | null
  targetEndDate: string | null
  totalUnits: number
  completedUnits: number
  previouslyCompleted?: number
  trackingMode?: UnitMode
}): { sentence: string; tone: 'ok' | 'warn' | 'done' } {
  const { targetEndDate, trackingMode } = input
  const tempo = calculatePlanTempo(input)
  if (tempo.remainingUnits === 0) return { sentence: 'Bu kaynak tamamlandı.', tone: 'done' }
  if (!targetEndDate)
    return { sentence: `${formatUnitCount(tempo.remainingUnits, trackingMode)} kaldı. Hedef tarihi belirlenmemiş.`, tone: 'ok' }
  if (tempo.isTargetReached)
    return { sentence: `Hedef tarihi doldu, ${formatUnitCount(tempo.remainingUnits, trackingMode)} kaldı.`, tone: 'warn' }
  if (
    tempo.requiredPacePerWeek !== null &&
    tempo.initialPacePerWeek !== null &&
    tempo.requiredPacePerWeek > tempo.initialPacePerWeek * 1.2
  )
    return { sentence: `Hedefe yetişmek için ${formatTempo(tempo.requiredPacePerWeek, trackingMode)} gerekiyor.`, tone: 'warn' }
  return { sentence: `Hedefe göre iyi gidiyor. ${formatTempo(tempo.requiredPacePerWeek, trackingMode)} yeterli.`, tone: 'ok' }
}
