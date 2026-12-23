import { describe, expect, it } from 'vitest'
import { nextReviewDay, subjectCounts } from '../src/mistakes/notebook'

// Hata Defteri'nin süzgeci ve "sıradaki tekrar" cümlesi.

const m = (subject: string, next: string | null = null, status = 'review') => ({ subject, status, next_review_on: next })

describe('subjectCounts', () => {
  it('çok kayıtlı ders önce; eşitse Türkçe alfabe', () => {
    expect(subjectCounts([m('Türkçe'), m('Çoğrafya'), m('Matematik'), m('Matematik'), m('Coğrafya')])).toEqual([
      { subject: 'Matematik', count: 2 },
      { subject: 'Coğrafya', count: 1 },
      { subject: 'Çoğrafya', count: 1 },
      { subject: 'Türkçe', count: 1 },
    ])
  })
})

describe('nextReviewDay', () => {
  const today = '2026-12-23'
  it('bugünden sonraki ilk tekrar günü ve o günkü sayı', () => {
    expect(nextReviewDay([m('a', '2026-12-26'), m('b', '2026-12-26'), m('c', '2027-01-02'), m('d', '2026-12-22')], today)).toEqual({ day: '2026-12-26', count: 2 })
  })
  it('öğrenilen ve arşivdeki sayılmaz; ileride tekrar yoksa boş', () => {
    expect(nextReviewDay([m('a', '2026-12-26', 'archived'), m('b', null, 'learned'), m('c', '2026-12-23')], today)).toBeNull()
  })
})
