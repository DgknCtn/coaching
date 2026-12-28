import { describe, expect, it } from 'vitest'
import { shortBookTitles, suggestedPoolBooks, visibleBooks } from '@/lib/book-row'

const b = (bookId: string, title = bookId, subject = 'Matematik') => ({ bookId, title, subject })

const t = (title: string, subject = 'Matematik', publisher: string | null = null) => ({ bookId: title, title, subject, publisher })
const names = (...books: ReturnType<typeof t>[]) => [...shortBookTitles(books).values()]

describe('kısa kitap adı (Revize 4.1 D5)', () => {
  it.each([
    // Sığan ad olduğu gibi yazılır.
    ['Parkur 10.Sınıf Matematik', 'Matematik', null, 'Parkur 10.Sınıf Matematik'],
    ['345 TYT Fizik Soru Bankası', 'Fizik', '345 Yayınları', '345 TYT Fizik Soru Bankası'],
    // Sığmayan addan tür kesilmez.
    ['Orijinal TYT-AYT Geometri Soru Bankası', 'Geometri', 'Orijinal Yayınları', 'Orijinal TYT-AYT · Geometri SB'],
    ['345 AllStar AYT Biyoloji Konu Anlatımı', 'Biyoloji', '345 Yayınları', '345 AllStar AYT · Biyoloji Anlatım'],
    ['345 AllStar TYT-AYT Geometri Konu Anlatım Seti', 'Geometri', '345 Yayınları', '345 AllStar · Geometri Anlatım'],
    ['Bilgi Sarmal AYT Logaritma ve Diziler Fasikülü', 'Matematik', 'Bilgi Sarmal', 'Bilgi Sarmal · Logaritma ve Diziler Fasikül'],
    // Yayın adı başlıkta yoksa eklenir.
    ['MÖF Matematik', 'Matematik', 'MikroOrijinal', 'MikroOrijinal MÖF Matematik'],
  ])('%s', (title, subject, publisher, short) => {
    expect(names(t(title, subject, publisher))).toEqual([short])
  })
  it('ekli ad yarım kalmaz: "345 AllStar ı" olmaz', () => {
    expect(names(t('345 AllStar AYT Kimya Konu Anlatımı', 'Kimya')).join()).not.toMatch(/ ı($| )/)
  })
  it('satırda aynı adla iki kitap durmaz', () => {
    const list = names(
      t('Barış 11. Sınıf Matematik Konu Denemeleri'),
      t('Barış 12. Sınıf Matematik Konu Denemeleri'),
      t('345 TYT-AYT Geometri Soru Bankası 1. Kitap', 'Geometri'),
      t('345 TYT-AYT Geometri Soru Bankası 2. Kitap', 'Geometri')
    )
    expect(new Set(list).size).toBe(4)
  })
  it('başlığı birebir aynı iki kitap numaralanır', () => {
    const m = shortBookTitles([{ ...t('Fasikül'), bookId: '1' }, { ...t('Fasikül'), bookId: '2' }])
    expect([...m.values()]).toEqual(['Fasikül', 'Fasikül (2)'])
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
