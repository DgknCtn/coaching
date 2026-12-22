import { describe, expect, it } from 'vitest'
import { homeworkOutsideWeek, organizeStudentHomework } from '../src/loaders/student-homework'

// Web /student ve mobil Ödevler aynı bölümlemeyi kullanır.
const b = (id: string, due: string, flow: string | null, statuses: string[], rejected = false) => ({
  id,
  due_date: due,
  status: 'active',
  weekly_flow_id: flow,
  homework_items: statuses.map(s => ({ status: s, rejected_at: rejected ? '2026-01-01' : null })),
})

describe('organizeStudentHomework', () => {
  it('aktif akış güncel hafta, diğerleri geçmiş borç; sayaçlar ayrı', () => {
    const r = organizeStudentHomework(
      [
        b('eski', '2020-01-01', null, ['pending']),
        b('bu-hafta-gec', '2020-01-02', 'akis', ['pending']),
        b('bu-hafta', '2999-01-01', 'akis', ['pending']),
        b('bitti', '2999-01-01', 'akis', ['completed']),
      ],
      'akis'
    )
    expect(r.overdueThisWeek).toBe(1)
    expect(r.pastOverdueCount).toBe(1)
    expect(r.openCount).toBe(3)
    expect(r.subtitle).toBe('Bu hafta 1 gecikmiş · geçmişten 1 gecikmiş · 3 açık ödev')
    expect(r.current.sections.map(s => s.state)).toEqual(['overdue', 'assigned', 'completed'])
    expect(r.past.sections.map(s => s.state)).toEqual(['overdue'])
  })
  it('akış yoksa her şey geçmiş borç; boşsa alt başlık yok', () => {
    expect(organizeStudentHomework([b('x', '2999-01-01', null, ['pending'])], null).past.sections.length).toBe(1)
    expect(organizeStudentHomework([], null).subtitle).toBeUndefined()
  })
  it('bu hafta geciken yoksa alt başlık yine büyük harfle başlar', () => {
    expect(organizeStudentHomework([b('eski', '2020-01-01', null, ['pending'])], null).subtitle).toBe('Geçmişten 1 gecikmiş · 1 açık ödev')
  })
})

// Haftam "açık bir çalışma haftan yok" derken 19 sayfa teslim bekliyordu
// (web-ux-plan O1).
describe('homeworkOutsideWeek', () => {
  const list = [
    b('hafta', '2999-01-01', 'akis', ['pending']),
    b('gelecek', '2999-01-01', null, ['pending']),
    b('geciken', '2020-01-01', null, ['pending', 'pending_approval']),
    b('gonderildi', '2020-01-01', 'eski-akis', ['pending_approval']),
    b('bitti', '2020-01-01', null, ['completed']),
  ]
  it('açık haftaya bağlı olmayan, bitmemiş her ödev; önce geciken', () => {
    expect(homeworkOutsideWeek(list, 'akis').map(x => x.id)).toEqual(['geciken', 'gelecek', 'gonderildi'])
  })
  it('hafta açılmamışsa bitmemiş ödevlerin hepsi', () => {
    expect(homeworkOutsideWeek(list, null).map(x => x.id)).toEqual(['geciken', 'hafta', 'gelecek', 'gonderildi'])
  })
})
