import { describe, expect, it } from 'vitest'
import { shortBookTitles, suggestedPoolBooks, visibleBooks } from '@/lib/book-row'

const b = (bookId: string, title = bookId, subject = 'Matematik') => ({ bookId, title, subject })

describe('kısa kitap adı', () => {
  it.each([
    ['Parkur 10.Sınıf Matematik', 'Matematik', 'Parkur'],
    ['Orijinal TYT-AYT Geometri Soru Bankası', 'Geometri', 'Orijinal'],
    ['Mikro Orijinal 10. Sınıf Matematik', 'Matematik', 'Mikro Orijinal'],
    ['Matematik Soru Bankası', 'Matematik', 'Matematik Soru Bankası'],
  ])('%s', (title, subject, short) => {
    expect(shortBookTitles([b('x', title, subject)]).get('x')).toBe(short)
  })
  it('aynı kısalan iki kitap tam adıyla durur', () => {
    const m = shortBookTitles([b('1', 'Orijinal TYT Matematik'), b('2', 'Orijinal AYT Matematik')])
    expect([...m.values()]).toEqual(['Orijinal TYT Matematik', 'Orijinal AYT Matematik'])
  })
})

describe('dörtten çok kitap', () => {
  const books = ['a', 'b', 'c', 'd', 'e', 'f'].map(id => b(id))
  it('dörde kadar hepsi görünür', () => expect(visibleBooks(books.slice(0, 4), [], 'a').hidden).toEqual([]))
  it('son kullanılan dördü, +2', () => {
    const r = visibleBooks(books, ['f', 'c', 'a', 'e'], 'f')
    expect(r.shown.map(x => x.bookId)).toEqual(['a', 'c', 'e', 'f'])
    expect(r.hidden).toHaveLength(2)
  })
  it('açık kitap hep görünür', () => {
    expect(visibleBooks(books, ['f', 'c', 'a', 'e'], 'b').shown.map(x => x.bookId)).toEqual(['a', 'b', 'c', 'f'])
  })
})

describe('"+" penceresinin ilk listesi', () => {
  const p = (title: string, subject: string, levelExam: string | null) => ({ title, subject, levelExam })
  const pool = [p('A', 'Matematik', '10. Sınıf'), p('B', 'Matematik', '11. Sınıf'), p('C', 'Fizik', '10. Sınıf')]
  it('önce sınıf ve ders', () => expect(suggestedPoolBooks(pool, '10. Sınıf', 'Matematik').map(x => x.title)).toEqual(['A']))
  it('ikisine uyan yoksa ders', () => expect(suggestedPoolBooks(pool, '12. Sınıf', 'Matematik').map(x => x.title)).toEqual(['A', 'B']))
  it('hiçbiri uymuyorsa hepsi', () => expect(suggestedPoolBooks(pool, 'Mezun', 'Tarih')).toHaveLength(3))
})
