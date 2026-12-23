import { describe, expect, it } from 'vitest'
import { widgetDays } from '../src/student-widget'

const trail = [
  { date: '2026-12-21', total: 2, done: 2 },
  { date: '2026-12-22', total: 1, done: 0 },
  { date: '2026-12-23', total: 4, done: 2 },
  { date: '2026-12-24', total: 1, done: 0 },
  { date: '2026-12-25', total: 0, done: 0 },
]
const days = widgetDays({ trail, today: '2026-12-23', waiting: 0, streak: 12 })

describe('öğrenci widget metni', () => {
  it('bugün: kalan iş, sayı ve seri', () => {
    expect(days[0]).toEqual({
      date: '2026-12-23',
      title: 'Çarşamba',
      count: '2/4',
      line: '2 çalışma kaldı',
      streak: '12 günlük iz',
      dots: ['done', 'missed', 'today', 'ahead', 'ahead'],
    })
  })
  it('yarın kendi işini gösterir; seri sözü verilmez', () => {
    expect(days[1]).toMatchObject({ date: '2026-12-24', title: 'Perşembe', count: '0/1', line: '1 çalışma var', streak: '' })
    expect(days[2]).toMatchObject({ count: '', line: 'Bu güne iş yok' })
  })
  it('hafta bitince eski hafta kalmaz', () => {
    expect(days.at(-1)).toMatchObject({ date: '2026-12-26', count: '', dots: [] })
    expect(widgetDays({ trail, today: '2027-01-10', waiting: 0, streak: 3 })).toHaveLength(1)
  })
  it('biten gün ve günü seçilmemiş iş', () => {
    const one = (total: number, done: number, waiting = 0) =>
      widgetDays({ trail: [{ date: '2026-12-23', total, done }], today: '2026-12-23', waiting, streak: 1 })[0]
    expect(one(3, 3).line).toBe('Günün işi bitti')
    expect(one(0, 0, 5).line).toBe('Günü seçilmemiş 5 çalışman var')
    expect(one(3, 0).streak).toBe('')
  })
})
