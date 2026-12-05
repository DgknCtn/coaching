import { describe, expect, it } from 'vitest'
import { readRepo } from './helpers/repo'

// F8 (İnceleme raporu, 05.12.2026): kitap havuzu sunucu tarafında sayfalanır.
describe('kitap havuzu sayfalama', () => {
  const page = readRepo('apps/web/app/(dashboard)/teacher/books/page.tsx')

  it('tek seferde 500 kart basılmaz; aralık + toplam sayı istenir', () => {
    expect(page).not.toMatch(/\.limit\(500\)/)
    expect(page).toMatch(/count: 'exact'/)
    expect(page).toMatch(/\.range\(from, from \+ BOOKS_PAGE_SIZE - 1\)/)
  })

  it('sayfa numarası dışa aktarım sorgusuna taşınmaz', () => {
    expect(page).toMatch(/const \{ page: pageParam, \.\.\.filters \} = await searchParams/)
  })

  it('filtre değişince sayfa numarası sıfırlanır', () => {
    expect(readRepo('apps/web/app/(dashboard)/teacher/books/book-pool-filters.tsx')).toMatch(/next\.delete\('page'\)/)
  })
})
