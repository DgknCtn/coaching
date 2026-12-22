// Öğrenci durum motoru (docs/web-ux-plan.md §7.5).
//
// Öğretmenin sorusu "kimle ilk ilgilenmeliyim?"dir. Motor teslimleri, geciken
// işi, haftanın temposunu, sessizliği ve haftalık planı birlikte okur; tek
// etiket ve o etiketin nedenlerini döndürür.
//
// 22.12.2026'da değişen kural: 16 öğrencinin 15'i alarmdaydı. Tek geciken
// çalışma "Geride", iki hafif işaret "Müdahale" yapıyordu; öğretmenin henüz
// bakmadığı teslim de öğrencinin sessizliği sayılıyordu.
//
//   Onayınızı bekliyor  Öğrenci göndermiş, sıra öğretmende.
//   Müdahale Gerekli    Yalnız uzun sessizlik ya da ağır gecikme.
//   Geride              İşin önemli bir payı gecikmiş ya da haftanın
//                       temposu belirgin düşük.
//   Plan yok            Haftalık plan yok, boş ya da çoktan bitmiş. Bu da
//                       öğretmenin işi.
//   Takip Et            Hafif işaret.
//   Yolunda             İşaret yok.
//
// TEMPO BANDIYLA KARIŞTIRILMAMALI: `weekly-flow.ts` · `paceBand()` yalnız
// "hızı yeter mi?" sorusunu yanıtlar.
//
// SAF: `new Date()` ÇAĞIRMAZ; bütün süreler parametreyle gelir.

import { countWithSuffix } from './work-summary'

export type StudentStatus = 'yolunda' | 'takip_et' | 'geride' | 'mudahale' | 'onay_bekliyor' | 'plan_yok'

export const STATUS_LABEL: Record<StudentStatus, string> = {
  yolunda: 'Yolunda',
  takip_et: 'Takip Et',
  geride: 'Geride',
  mudahale: 'Müdahale Gerekli',
  onay_bekliyor: 'Onayınızı bekliyor',
  plan_yok: 'Plan yok',
}

/** İlgi sırası: süzgeçler ve listeler bu sırayı kullanır. */
export const STATUS_ORDER: readonly StudentStatus[] = [
  'mudahale',
  'geride',
  'onay_bekliyor',
  'plan_yok',
  'takip_et',
  'yolunda',
]

/**
 * Eşikler TEK yerde ve AYARLANABİLİR; karşılaştırmaların içine yazılmaz.
 *
 * Başlangıç değerleri 23.12.2026'da mevcut 16 öğrencinin eski ve yeni sonucu
 * yan yana çıkarılarak seçildi. Son sözü öğretmenin işaretlediği liste söyler.
 */
export interface StatusThresholds {
  /** "Takip Et": beklenen ilerlemenin bu kadar PUAN altı. */
  watchGapPoints: number
  /** "Geride": beklenen ilerlemenin bu kadar PUAN altı. */
  behindGapPoints: number
  /** "Geride": temasa bu kadar saat kalmışken ilerleme aşağıdaki eşiğin altındaysa. */
  contactSoonHours: number
  contactSoonMinPercent: number
  /** Teslim günü gelen işin ne kadarı (%) gecikmişse "Takip Et" / "Geride". */
  overdueWatchPercent: number
  overdueBehindPercent: number
  /** "Müdahale": payı bu kadar (%) ve en eskisi bu kadar gündür gecikiyorsa. */
  overdueHeavyPercent: number
  overdueHeavyDays: number
  /** Bundan az geciken çalışma tek başına "Geride" ya da "Müdahale" yapmaz. */
  overdueMinCount: number
  /** "Takip Et": bekleyen işi varken bu kadar gündür çalışma yoksa. */
  silentWorkDays: number
  /** "Müdahale": bu kadar gündür çalışma, plan, not, bildirim HİÇBİRİ yoksa. */
  longSilenceDays: number
  /** Haftalık plan bu kadar gün önce bitmiş ve yenisi açılmamışsa plan yok sayılır. */
  planEndedDays: number
}

export const STATUS_THRESHOLDS: StatusThresholds = {
  watchGapPoints: 10,
  behindGapPoints: 20,
  contactSoonHours: 48,
  contactSoonMinPercent: 70,
  overdueWatchPercent: 10,
  overdueBehindPercent: 25,
  overdueHeavyPercent: 50,
  overdueHeavyDays: 7,
  overdueMinCount: 2,
  silentWorkDays: 3,
  longSilenceDays: 7,
  planEndedDays: 7,
}

const HOUR_MS = 3_600_000

/** Geciken iş; son 30 günün teslim günleri üzerinden (179). */
export interface OverdueWork {
  /** Teslim günü geçmiş, gönderilmemiş çalışma. */
  count: number
  /** Aynı sürede teslim günü gelen bütün iş. Okunamadıysa null: oran uydurulmaz. */
  due: number | null
  /** En eski gecikmenin yaşı (gün). */
  oldestDays: number | null
}

export interface StatusInput {
  /** Öğrencinin gönderdiği, öğretmenin henüz bakmadığı çalışma. */
  pendingApproval: number
  /** Haftalık akış açık mı? */
  hasPlan: boolean
  /** Haftaya verilen iş. 0: hafta açık ama ödev verilmemiş. */
  plannedItems: number
  /** Haftanın bitişinden bu yana geçen gün; sürüyorsa eksi. */
  daysSincePlanEnd: number | null
  /** Teslim edilen / haftanın yükü × 100. */
  submittedPercent: number
  /** O ana kadar gelinmiş olması beklenen yüzde. Ölçülemiyorsa null. */
  expectedPercent: number | null
  /** Sıradaki temasa kalan süre (ms). Temas planlanmadıysa null. */
  msToNextContact: number | null
  overdue: OverdueWork
  /** Durum bildiriminin gecikme süresi (saat). Gecikme yoksa 0. */
  checkInOverdueHours: number
  /**
   * Bekleyen işi varken kaç gündür çalışma yok. Bekleyen iş yoksa ya da
   * öğrenci hiç teslim yapmadıysa null: ölçülemeyen şey suçlama değildir.
   */
  silentDays: number | null
  /** Planlama, akademik not, durum bildirimi: son izden bu yana geçen gün. */
  lastSignDays: number | null
}

export interface StatusResult {
  status: StudentStatus
  /** Kararın nedenleri, en önemlisi başta. Yolunda ise boş. */
  signals: string[]
}

function overdueText({ count, due, oldestDays }: OverdueWork): string {
  if (due === null) return `${count} geciken çalışma`
  const old = oldestDays !== null && oldestDays > 1
  if (due <= 1) return old ? `1 çalışma ${oldestDays} gündür gecikiyor` : '1 çalışma gecikti'
  const share = count >= due ? 'hepsi' : countWithSuffix(count)
  return `${due} çalışmanın ${share} gecikti${old ? `, en eskisi ${oldestDays} gündür` : ''}`
}

export function computeStudentStatus(
  input: StatusInput,
  t: StatusThresholds = STATUS_THRESHOLDS
): StatusResult {
  const { overdue, silentDays } = input

  const planIssue = !input.hasPlan
    ? 'Haftalık plan yok'
    : input.plannedItems === 0
      ? 'Haftaya ödev verilmedi'
      : input.daysSincePlanEnd !== null && input.daysSincePlanEnd >= t.planEndedDays
        ? `Haftalık plan ${input.daysSincePlanEnd} gün önce bitti`
        : null

  const critical: string[] = []
  const behind: string[] = []
  const watch: string[] = []

  // GECİKEN İŞ: 200 işin 17'si ile 20 işin 17'si aynı şey değildir.
  if (overdue.count > 0) {
    const percent = overdue.due ? (overdue.count / overdue.due) * 100 : null
    const enough = percent !== null && overdue.count >= t.overdueMinCount
    if (enough && percent >= t.overdueHeavyPercent && (overdue.oldestDays ?? 0) >= t.overdueHeavyDays) {
      critical.push(overdueText(overdue))
    } else if (enough && percent >= t.overdueBehindPercent) {
      behind.push(overdueText(overdue))
    } else if (percent === null || percent >= t.overdueWatchPercent) {
      watch.push(overdueText(overdue))
    }
  }

  // SESSİZLİK: plan yapmak, not yazmak çalışmak değildir ama öğrencinin
  // karanlıkta olmadığını gösterir.
  if (silentDays !== null) {
    const quietDays = Math.min(silentDays, input.lastSignDays ?? silentDays)
    if (quietDays >= t.longSilenceDays) critical.push(`${quietDays} gündür hiçbir hareket yok`)
    else if (silentDays >= t.silentWorkDays) watch.push(`${silentDays} gündür çalışma teslimi yok`)
  }

  // TEMPO yalnız süren ve içinde iş olan haftada ölçülür.
  if (!planIssue) {
    const gap = input.expectedPercent === null ? 0 : input.expectedPercent - input.submittedPercent
    if (gap >= t.behindGapPoints) behind.push(`Beklenenin ${Math.round(gap)} puan altında`)
    else if (gap >= t.watchGapPoints) watch.push(`Beklenenin ${Math.round(gap)} puan altında`)
    if (
      input.msToNextContact !== null &&
      input.msToNextContact <= t.contactSoonHours * HOUR_MS &&
      input.submittedPercent < t.contactSoonMinPercent
    ) {
      behind.push('Temas yaklaştı, ilerleme yetersiz')
    }
  }

  if (input.checkInOverdueHours > 0) watch.push('Durum bildirimi gecikti')

  const plan = planIssue ? [planIssue] : []
  if (input.pendingApproval > 0) {
    return {
      status: 'onay_bekliyor',
      signals: [`${input.pendingApproval} çalışma onayınızı bekliyor`, ...critical, ...behind, ...plan, ...watch],
    }
  }
  if (critical.length > 0) return { status: 'mudahale', signals: [...critical, ...behind, ...plan, ...watch] }
  if (behind.length > 0) return { status: 'geride', signals: [...behind, ...plan, ...watch] }
  if (planIssue) return { status: 'plan_yok', signals: [...plan, ...watch] }
  if (watch.length > 0) return { status: 'takip_et', signals: watch }
  return { status: 'yolunda', signals: [] }
}

// ============================================================
// BİLDİRİM / NOT SÜTUNU
// ============================================================

export type NoticeKind = 'check_in_late' | 'note' | 'check_in_done' | 'none'

export interface NoticeSignal {
  kind: NoticeKind
  label: string
}

/**
 * Dashboard'un "Bildirim / Not" hücresi (§5).
 *
 * ÖNCELİK SIRASI BELGEDEN: *"gecikmiş bildirim → önemli not → zamanında
 * bildirim."* Üç şey aynı anda doğru olabilir; sütun tek satır ve en
 * acil olanı göstermeli.
 *
 * NOT İÇERİĞİ ASLA DÖNMEZ — yalnız "Not var" (§5 ve §8):
 *   "Not içeriği Dashboard'da gösterilmez. Zoom/Meet ekran paylaşımında
 *    öğretmenin özel notu açığa çıkmamalıdır."
 * Bu yüzden fonksiyon notun METNİNİ parametre olarak bile almaz; alsaydı
 * bir gün birinin onu ekrana basması an meselesi olurdu.
 *
 * Yalnız TEMAS ekseni: gecikme ve onay kendi sütunlarında zaten görünüyor.
 */
export function noticeSignal(input: {
  checkInOverdueHours: number
  hasImportantNote: boolean
  hasCheckedIn: boolean
}): NoticeSignal {
  const { checkInOverdueHours, hasImportantNote, hasCheckedIn } = input

  if (checkInOverdueHours > 0) {
    const days = Math.floor(checkInOverdueHours / 24)
    return {
      kind: 'check_in_late',
      label:
        days >= 1
          ? `${days} gün gecikti`
          : `${Math.max(1, Math.floor(checkInOverdueHours))} saat gecikti`,
    }
  }
  if (hasImportantNote) return { kind: 'note', label: 'Not var' }
  if (hasCheckedIn) return { kind: 'check_in_done', label: 'Bildirim yaptı' }
  return { kind: 'none', label: '—' }
}

/**
 * Beklenen ilerleme yüzdesi (§7 "Beklenen ilerleme").
 *
 * *"Çalışma döneminin başlangıcı ile TESLİM KESİM ZAMANI arasındaki süre
 * yüzde olarak hesaplanır."*
 *
 * KESİM ZAMANI, TEMASIN KENDİSİ DEĞİLDİR. Online grup dersinde ödev ders
 * başlangıcından 6 saat önce teslim edilmiş olmalı; §6'nın örneği: ders
 * 20:00 ise kesim 14:00 ve *"gecikme ve durum motoru 20:00 değil 14:00
 * üzerinden çalışır."* Bu pay veri modelinde zaten var —
 * `student_services.submission_offset_minutes` (074) — bu yüzden burada
 * yeni bir kural değil, hazır değer kullanılıyor.
 *
 * Başlangıç yoksa ya da pencere sıfır/negatifse ölçüm YAPILMAZ (null):
 * uydurulmuş bir beklenti, öğretmenin koymadığı bir standarttır.
 */
export function expectedProgressPercent(input: {
  startedAt: Date | null
  submissionCutoffAt: Date | null
  now: Date
}): number | null {
  const { startedAt, submissionCutoffAt, now } = input
  if (!startedAt || !submissionCutoffAt) return null

  const total = submissionCutoffAt.getTime() - startedAt.getTime()
  if (total <= 0) return null

  const elapsed = now.getTime() - startedAt.getTime()
  if (elapsed <= 0) return 0
  if (elapsed >= total) return 100

  return (elapsed / total) * 100
}
