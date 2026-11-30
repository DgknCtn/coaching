import { describe, expect, it } from 'vitest'
import { organizeStudentHomework } from '../src/loaders/student-homework'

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
})
