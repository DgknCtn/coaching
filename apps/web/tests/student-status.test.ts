import { describe, expect, it } from 'vitest'

import {
  computeStudentStatus,
  expectedProgressPercent,
  noticeSignal,
  STATUS_LABEL,
  STATUS_THRESHOLDS,
  type StatusInput,
} from '@/lib/student-status'

// ============================================================
// DURUM MOTORU (docs/web-ux-plan.md §7.5)
//
// Etiket öğretmenin gününü sıralıyor. 22.12.2026'da 16 öğrencinin 15'i
// alarmdaydı: teslim yapıp onay bekleyen öğrenci "Müdahale", 51 işinin
// hiçbirini yapmayan "Geride" görünüyordu. Herkes kırmızıysa kimse
// kırmızı değildir.
//
// Eşik sayıları STATUS_THRESHOLDS'tan okunur: eşik ayarlanınca test değil,
// yalnız o tablo değişir.
// ============================================================

const T = STATUS_THRESHOLDS
const HOUR = 3_600_000

/** Her boyutu nötr olan bir öğrenci; testler tek tek bozar. */
function base(overrides: Partial<StatusInput> = {}): StatusInput {
  return {
    pendingApproval: 0,
    hasPlan: true,
    plannedItems: 30,
    daysSincePlanEnd: -3,
    submittedPercent: 80,
    expectedPercent: 80,
    msToNextContact: 5 * 24 * HOUR,
    overdue: { count: 0, due: 0, oldestDays: null },
    checkInOverdueHours: 0,
    silentDays: null,
    lastSignDays: null,
    ...overrides,
  }
}

/** Son bir ayda teslim günü gelen `due` işten `count` tanesi yapılmamış. */
const overdue = (count: number, due: number, oldestDays: number) => ({ overdue: { count, due, oldestDays } })

const status = (o: Partial<StatusInput>) => computeStudentStatus(base(o)).status
const signals = (o: Partial<StatusInput>) => computeStudentStatus(base(o)).signals

describe('Onayınızı bekliyor: öğrenci teslim ettiyse sıra öğretmende', () => {
  it('22 gündür onay bekleyen 17 iş öğrencinin sessizliği sayılmaz (C2)', () => {
    const r = computeStudentStatus(base({ pendingApproval: 17, silentDays: 22 }))
    expect(r.status).toBe('onay_bekliyor')
    expect(r.signals[0]).toBe('17 çalışma onayınızı bekliyor')
  })

  it('ağır gecikme de olsa müdahale sayılmaz, ama gecikme gizlenmez', () => {
    // §2.0'ın örneği: 24 sayfanın 5'i onayda, 19'u gecikmiş.
    const r = computeStudentStatus(base({ pendingApproval: 5, ...overdue(19, 24, 30) }))
    expect(r.status).toBe('onay_bekliyor')
    expect(r.signals).toEqual(['5 çalışma onayınızı bekliyor', "24 çalışmanın 19'u gecikti, en eskisi 30 gündür"])
  })
})

describe('Geciken iş: sayıyla değil, oranla ve yaşla', () => {
  it('tek geciken çalışma "Geride" yapmaz', () => {
    expect(status(overdue(1, 1, 1))).not.toBe('geride')
    expect(status(overdue(1, 1, 60))).not.toBe('mudahale')
  })

  it('aynı 17 geciken iş, 20 işte "Geride", 200 işte "Yolunda"', () => {
    expect(status(overdue(17, 20, 2))).toBe('geride')
    expect(status(overdue(17, 200, 2))).toBe('yolunda')
  })

  it('küçük pay "Takip Et"', () => {
    expect(status(overdue(T.overdueWatchPercent, 100, 29))).toBe('takip_et')
    expect(status(overdue(T.overdueWatchPercent - 1, 100, 29))).toBe('yolunda')
  })

  it('ağır gecikme (çoğu yapılmamış ve üzerinden zaman geçmiş) müdahaledir', () => {
    expect(status(overdue(51, 51, 20))).toBe('mudahale')
    expect(status(overdue(T.overdueHeavyPercent, 100, T.overdueHeavyDays))).toBe('mudahale')
  })

  it('aynı pay henüz yeniyse müdahale değil "Geride"', () => {
    expect(status(overdue(11, 11, T.overdueHeavyDays - 1))).toBe('geride')
  })

  it('gerekçe oranı söyler', () => {
    expect(signals(overdue(44, 82, 18))).toEqual(["82 çalışmanın 44'ü gecikti, en eskisi 18 gündür"])
    expect(signals(overdue(11, 11, 1))).toEqual(['11 çalışmanın hepsi gecikti'])
  })

  it('verilen iş okunamadıysa oran uydurulmaz: yalnız takip edilir', () => {
    const r = computeStudentStatus(base({ overdue: { count: 40, due: null, oldestDays: null } }))
    expect(r.status).toBe('takip_et')
    expect(r.signals).toEqual(['40 geciken çalışma'])
  })
})

describe('Müdahale Gerekli yalnız uzun sessizlik ya da ağır gecikmedir', () => {
  it('uzun sessizlik: teslim, plan, not, bildirim yok', () => {
    const r = computeStudentStatus(base({ silentDays: T.longSilenceDays }))
    expect(r.status).toBe('mudahale')
    expect(r.signals[0]).toBe(`${T.longSilenceDays} gündür hiçbir hareket yok`)
  })

  it('ne kadar uzun sessizse o kadar görünür (106 regresyonu)', () => {
    expect(status({ silentDays: 32 })).toBe('mudahale')
    expect(status({ silentDays: 200, lastSignDays: 180 })).toBe('mudahale')
  })

  it('kısa sessizlik takip edilir, müdahale değildir', () => {
    expect(status({ silentDays: T.silentWorkDays })).toBe('takip_et')
    expect(status({ silentDays: T.longSilenceDays - 1 })).toBe('takip_et')
    expect(status({ silentDays: T.silentWorkDays - 1 })).toBe('yolunda')
  })

  it('Buse: günlerdir teslim yok ama dün not yazmış; karanlıkta değil', () => {
    const r = computeStudentStatus(base({ silentDays: 12, lastSignDays: 1 }))
    expect(r.status).toBe('takip_et')
    expect(r.signals).toEqual(['12 gündür çalışma teslimi yok'])
  })

  it('ölçülemeyen sessizlik (hiç teslim yok, bekleyen iş yok) suçlama değildir', () => {
    expect(status({ silentDays: null })).toBe('yolunda')
  })

  it('hafif işaretlerin üst üste binmesi müdahale yapmaz', () => {
    const r = computeStudentStatus(
      base({
        submittedPercent: 0,
        expectedPercent: 100,
        msToNextContact: 5 * HOUR,
        checkInOverdueHours: 200,
        ...overdue(11, 11, 1),
      })
    )
    expect(r.status).toBe('geride')
  })
})

describe('Geride ve Takip Et: haftanın temposu', () => {
  it('beklenenin belirgin altında', () => {
    expect(status({ submittedPercent: 100 - T.behindGapPoints, expectedPercent: 100 })).toBe('geride')
  })

  it('beklenenin biraz altında', () => {
    expect(status({ submittedPercent: 100 - T.watchGapPoints, expectedPercent: 100 })).toBe('takip_et')
    expect(status({ submittedPercent: 100 - T.watchGapPoints + 1, expectedPercent: 100 })).toBe('yolunda')
  })

  it('temas yaklaştı ve iş az', () => {
    const soon = { expectedPercent: 60, submittedPercent: 60, msToNextContact: T.contactSoonHours * HOUR }
    expect(status(soon)).toBe('geride')
    expect(status({ ...soon, msToNextContact: null })).toBe('yolunda')
    expect(status({ ...soon, submittedPercent: T.contactSoonMinPercent })).toBe('yolunda')
  })

  it('beklenti ölçülemiyorsa tempo yargılanmaz', () => {
    expect(status({ submittedPercent: 0, expectedPercent: null })).toBe('yolunda')
  })

  it('durum bildirimi gecikmesi takip edilir', () => {
    expect(signals({ checkInOverdueHours: 5 })).toEqual(['Durum bildirimi gecikti'])
    expect(status({ checkInOverdueHours: 500 })).toBe('takip_et')
  })
})

describe('Plan yok: öğretmenin işi', () => {
  it('haftalık akış hiç açılmamış', () => {
    const r = computeStudentStatus(base({ hasPlan: false, plannedItems: 0, daysSincePlanEnd: null }))
    expect(r).toEqual({ status: 'plan_yok', signals: ['Haftalık plan yok'] })
  })

  it('hafta açık ama ödev verilmemiş: "95 puan geride" denmez', () => {
    const r = computeStudentStatus(base({ plannedItems: 0, submittedPercent: 0, expectedPercent: 95, msToNextContact: 3 * HOUR }))
    expect(r).toEqual({ status: 'plan_yok', signals: ['Haftaya ödev verilmedi'] })
  })

  it('haftası çoktan bitmiş, yenisi açılmamış öğrenci "Yolunda" değildir', () => {
    const r = computeStudentStatus(base({ daysSincePlanEnd: 30, submittedPercent: 0, expectedPercent: null }))
    expect(r).toEqual({ status: 'plan_yok', signals: ['Haftalık plan 30 gün önce bitti'] })
  })

  it('hafta yeni bittiyse yenisi için süre tanınır', () => {
    expect(status({ daysSincePlanEnd: T.planEndedDays - 1 })).toBe('yolunda')
    expect(status({ daysSincePlanEnd: T.planEndedDays })).toBe('plan_yok')
  })

  it('bitmiş haftanın temposu ölçülmez', () => {
    expect(status({ daysSincePlanEnd: 30, submittedPercent: 59, expectedPercent: 100 })).toBe('plan_yok')
  })

  it('daha ağır bir durum varsa o yazılır, plansızlık ikinci gerekçe olur', () => {
    const r = computeStudentStatus(base({ hasPlan: false, plannedItems: 0, daysSincePlanEnd: null, ...overdue(51, 51, 20) }))
    expect(r.status).toBe('mudahale')
    expect(r.signals).toContain('Haftalık plan yok')
  })
})

describe('Yolunda', () => {
  it('her şey temizse gerekçe de yoktur', () => {
    expect(computeStudentStatus(base())).toEqual({ status: 'yolunda', signals: [] })
  })

  it('yolunda olmayan her sonuç bir neden söyler', () => {
    const cases: Partial<StatusInput>[] = [
      { pendingApproval: 1 },
      { silentDays: 40 },
      { hasPlan: false },
      { checkInOverdueHours: 1 },
      { submittedPercent: 0, expectedPercent: 90 },
      overdue(9, 10, 9),
    ]
    for (const c of cases) expect(signals(c).length).toBeGreaterThan(0)
  })
})

describe('etiketler', () => {
  it('her durumun Türkçe karşılığı var', () => {
    expect(STATUS_LABEL).toEqual({
      yolunda: 'Yolunda',
      takip_et: 'Takip Et',
      geride: 'Geride',
      mudahale: 'Müdahale Gerekli',
      onay_bekliyor: 'Onayınızı bekliyor',
      plan_yok: 'Plan yok',
    })
  })
})

describe('expectedProgressPercent — kesim zamanı üzerinden', () => {
  const START = new Date('2026-09-13T10:00:00+03:00')
  const CUTOFF = new Date('2026-09-20T10:00:00+03:00')

  it('sürenin yarısında %50 beklenir', () => {
    const r = expectedProgressPercent({
      startedAt: START,
      submissionCutoffAt: CUTOFF,
      now: new Date('2026-09-16T22:00:00+03:00'),
    })
    expect(r).toBeCloseTo(50, 0)
  })

  it('başlamadan önce beklenti sıfırdır', () => {
    expect(
      expectedProgressPercent({
        startedAt: START,
        submissionCutoffAt: CUTOFF,
        now: new Date('2026-09-12T10:00:00+03:00'),
      })
    ).toBe(0)
  })

  it('kesim geçtiyse beklenti %100 olur, aşmaz', () => {
    expect(
      expectedProgressPercent({
        startedAt: START,
        submissionCutoffAt: CUTOFF,
        now: new Date('2026-09-25T10:00:00+03:00'),
      })
    ).toBe(100)
  })

  it('başlangıç ya da kesim yoksa ölçüm YAPILMAZ', () => {
    expect(
      expectedProgressPercent({ startedAt: null, submissionCutoffAt: CUTOFF, now: START })
    ).toBeNull()
    expect(
      expectedProgressPercent({ startedAt: START, submissionCutoffAt: null, now: START })
    ).toBeNull()
  })

  it('sıfır uzunluktaki pencerede ölçüm YAPILMAZ', () => {
    // Sıfıra bölme yerine "bilinmiyor" demek doğru: uydurulmuş bir
    // beklenti, öğretmenin koymadığı bir standarttır.
    expect(
      expectedProgressPercent({
        startedAt: START,
        submissionCutoffAt: START,
        now: START,
      })
    ).toBeNull()
  })

  it('kesim zamanı temasın kendisi değil, payı düşülmüş hâlidir', () => {
    // §6: ders 20:00 ise kesim 14:00 (submission_offset_minutes = 360)
    // ve "durum motoru 20:00 değil 14:00 üzerinden çalışır."
    const lessonStart = new Date('2026-09-20T20:00:00+03:00')
    const cutoff = new Date(lessonStart.getTime() - 360 * 60_000)
    expect(cutoff.toISOString()).toBe(new Date('2026-09-20T14:00:00+03:00').toISOString())

    // Aynı anda bakıldığında kesim üzerinden beklenti DAHA YÜKSEK olur:
    // öğrencinin elinde daha az zaman vardır.
    const now = new Date('2026-09-19T20:00:00+03:00')
    const byCutoff = expectedProgressPercent({
      startedAt: START,
      submissionCutoffAt: cutoff,
      now,
    })!
    const byLesson = expectedProgressPercent({
      startedAt: START,
      submissionCutoffAt: lessonStart,
      now,
    })!
    expect(byCutoff).toBeGreaterThan(byLesson)
  })
})

describe('noticeSignal — Bildirim / Not sütunu (§5)', () => {
  it('gecikmiş bildirim her şeyin önünde gelir', () => {
    // Öncelik: gecikmiş bildirim → önemli not → zamanında bildirim.
    const r = noticeSignal({
      checkInOverdueHours: 48,
      hasImportantNote: true,
      hasCheckedIn: true,
    })
    expect(r.kind).toBe('check_in_late')
    expect(r.label).toBe('2 gün gecikti')
  })

  it('bir günden kısa gecikme saat olarak yazılır', () => {
    // "0 gün gecikti" anlamsız olurdu.
    expect(
      noticeSignal({ checkInOverdueHours: 5, hasImportantNote: false, hasCheckedIn: false })
        .label
    ).toBe('5 saat gecikti')
  })

  it('gecikme yoksa önemli not gösterilir', () => {
    const r = noticeSignal({
      checkInOverdueHours: 0,
      hasImportantNote: true,
      hasCheckedIn: true,
    })
    expect(r.kind).toBe('note')
    expect(r.label).toBe('Not var')
  })

  it('yalnız zamanında bildirim varsa o gösterilir', () => {
    expect(
      noticeSignal({ checkInOverdueHours: 0, hasImportantNote: false, hasCheckedIn: true })
        .kind
    ).toBe('check_in_done')
  })

  it('hiçbiri yoksa tire', () => {
    expect(
      noticeSignal({ checkInOverdueHours: 0, hasImportantNote: false, hasCheckedIn: false })
        .label
    ).toBe('—')
  })

  it('notun METNİ hiçbir çıktıda yer almaz', () => {
    // §8: "Zoom/Meet ekran paylaşımında öğretmenin özel notu açığa
    // çıkmamalıdır." Fonksiyon metni parametre olarak bile almıyor;
    // bu test imzanın kazara genişlemesini de yakalar.
    const r = noticeSignal({
      checkInOverdueHours: 0,
      hasImportantNote: true,
      hasCheckedIn: false,
    })
    expect(Object.values(r).join(' ')).not.toMatch(/[a-zçğıöşü]{20,}/i)
    expect(r.label).toBe('Not var')
  })
})
