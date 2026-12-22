import { describe, it, expect } from 'vitest'
import { recordableStatus, silentDaysFromRow, statusFromOperationRow, type OperationStatusRow } from '@/lib/operation-status'
import { STATUS_LABEL, STATUS_THRESHOLDS } from '@/lib/student-status'
import type { StudentWorkload } from '@iz/shared/loaders/student-workload'

// Panel, Öğrenciler listesi ve mobil durumu AYNI fonksiyonla hesaplıyor.
// Örnekler 23.12.2026'da canlıda görülen durumlardır (kişisel bilgi yok).

const NOW = new Date('2026-12-23T12:00:00+03:00')
const daysAgo = (d: number) => new Date(NOW.getTime() - d * 86_400_000).toISOString()

const row = (o: Partial<OperationStatusRow> = {}): OperationStatusRow => ({
  weekly_flow_id: 'f1',
  flow_started_at: daysAgo(3),
  flow_due_at: daysAgo(-4),
  weekly_total: 30,
  weekly_submitted: 15,
  weekly_submitted_percent: 50,
  approval_pending_count: 0,
  overdue_work_count: 0,
  next_contact_at: null,
  submission_cutoff_at: null,
  status_update_due_at: null,
  last_check_in_at: null,
  days_since_real_work: null,
  last_planning_at: null,
  last_academic_note_at: null,
  ...o,
})
const work = (o: Partial<StudentWorkload> = {}): StudentWorkload => ({
  due: 0,
  overdue: 0,
  oldestOverdueDays: null,
  open: 15,
  markedByTeacher: 0,
  ...o,
})
const status = (r: Partial<OperationStatusRow>, w: StudentWorkload | null = work()) => statusFromOperationRow(row(r), w, NOW).status

describe('statusFromOperationRow', () => {
  it('sağlıklı bir hafta yolundadır', () => {
    expect(statusFromOperationRow(row(), work(), NOW)).toEqual({ status: 'yolunda', signals: [] })
  })

  it('demo öğrenci (§2.0): 5 sayfa onayda, 19 sayfa gecikmiş, 5 gün önce teslim', () => {
    const r = statusFromOperationRow(
      row({ weekly_flow_id: null, flow_started_at: null, flow_due_at: null, weekly_total: 0, approval_pending_count: 5, overdue_work_count: 19, days_since_real_work: 5 }),
      work({ due: 24, overdue: 19, oldestOverdueDays: 5, open: 19 }),
      NOW
    )
    expect(r.status).toBe('onay_bekliyor')
    expect(r.signals.join(' ')).not.toContain('hiçbir hareket yok')
    expect(r.signals).toContain("24 çalışmanın 19'u gecikti, en eskisi 5 gündür")
  })

  it('hafta açık ama ödev yok: beklenti ölçülmez', () => {
    expect(status({ flow_started_at: daysAgo(3), submission_cutoff_at: daysAgo(-1), weekly_total: 0, weekly_submitted: 0, weekly_submitted_percent: 0 }, null)).toBe('plan_yok')
  })

  it('bir ay önce bitmiş, hiçbir işi yapılmamış hafta "Yolunda" değildir', () => {
    expect(status({ flow_started_at: daysAgo(37), flow_due_at: daysAgo(30), weekly_submitted: 0, weekly_submitted_percent: 0 })).toBe('plan_yok')
  })

  it('öğretmenin işaretlediği iş de harekettir: sessizlik sayılmaz', () => {
    const quiet = { days_since_real_work: 16, last_planning_at: daysAgo(15) }
    expect(status(quiet, work({ markedByTeacher: 29 }))).toBe('yolunda')
    expect(status(quiet, work({ markedByTeacher: 0 }))).toBe('mudahale')
  })

  it('verilen iş okunamazsa gecikme görünür ama oran uydurulmaz', () => {
    const r = statusFromOperationRow(row({ overdue_work_count: 12 }), null, NOW)
    expect(r).toEqual({ status: 'takip_et', signals: ['12 geciken çalışma'] })
  })

  it('eski üçlü sözlük kullanılmıyor', () => {
    const labels = Object.values(STATUS_LABEL)
    for (const old of ['İyi', 'Dikkat', 'Kritik']) expect(labels).not.toContain(old)
  })
})

describe('silentDaysFromRow: "Takip Gerekenler" listesinin ölçütü', () => {
  const r = { days_since_real_work: 22 }
  it('bekleyen işi varken teslim yapmayan öğrenci', () => {
    expect(silentDaysFromRow(row(r), work())).toBe(22)
  })
  it('teslimi onay bekleyen öğrenci sessiz değildir', () => {
    expect(silentDaysFromRow(row({ ...r, approval_pending_count: 17 }), work())).toBeNull()
  })
  it('bekleyen işi olmayan öğrenci sessiz değildir', () => {
    expect(silentDaysFromRow(row(r), work({ open: 0 }))).toBeNull()
  })
  it('hiç teslim yapmamış öğrencide ölçüm yoktur', () => {
    expect(silentDaysFromRow(row(), work())).toBeNull()
  })
  it('iş yükü okunamadıysa satırın kendi sayılarına bakılır', () => {
    expect(silentDaysFromRow(row(r), null)).toBe(22)
    expect(silentDaysFromRow(row({ ...r, weekly_total: 8, weekly_submitted: 8 }), null)).toBeNull()
  })
})

describe('recordableStatus: müdahale kaydı eski sözlüğü tutar (118)', () => {
  it('veritabanı yalnız dört durumu kabul eder; yenileri "Takip Et" yazılır', () => {
    expect(Object.keys(STATUS_LABEL).map(s => recordableStatus(s as keyof typeof STATUS_LABEL))).toEqual([
      'yolunda', 'takip_et', 'geride', 'mudahale', 'takip_et', 'takip_et',
    ])
  })
})

describe('eşikler', () => {
  it('"Geride" payı "Takip Et" payından, ağır gecikme de ikisinden büyüktür', () => {
    const t = STATUS_THRESHOLDS
    expect(t.overdueWatchPercent).toBeLessThan(t.overdueBehindPercent)
    expect(t.overdueBehindPercent).toBeLessThan(t.overdueHeavyPercent)
    expect(t.silentWorkDays).toBeLessThan(t.longSilenceDays)
  })
})
