import { expect, test, vi } from 'vitest'
import { copyLibraryBook, suggestBooks, type LibraryBook } from '../src/services/book-library'

const book = (id: string, level: string | null, subject = 'Matematik'): LibraryBook => ({ id, title: id, subject, publisher: null, level_exam: level })

test('öğrencinin sınavına uyan kitaplar önce, en çok 6', () => {
  const list = [book('lgs', 'LGS'), book('genel', null), ...Array.from({ length: 8 }, (_, i) => book(`yks${i}`, 'TYT'))]
  const ids = suggestBooks(list, 'TYT').map(b => b.id)
  expect(ids).toHaveLength(6)
  expect(ids.every(i => i.startsWith('yks'))).toBe(true)
  expect(suggestBooks([book('genel', null), book('lgs', 'LGS')], 'LGS').map(b => b.id)).toEqual(['lgs', 'genel'])
})

test('kütüphane kitabı havuza kopyalanır, dönen kimlik KOPYANINDIR', async () => {
  const rpc = vi.fn(async () => ({ error: null }))
  const query = { select: () => query, eq: vi.fn(() => query), limit: () => query, maybeSingle: async () => ({ data: { id: 'kopya' }, error: null }) }
  const db = { rpc, from: () => query } as never
  expect(await copyLibraryBook(db, 'w1', 'kaynak')).toEqual({ bookId: 'kopya' })
  expect(rpc).toHaveBeenCalledWith('copy_library_books', { p_workspace_id: 'w1', p_book_ids: ['kaynak'] })
  expect(query.eq).toHaveBeenCalledWith('library_source_book_id', 'kaynak')
})

test('YKS öğrencisine TYT ve AYT kitapları önerilir', () => {
  expect(suggestBooks([book('lgs', 'LGS'), book('ayt', 'AYT'), book('tyt', 'TYT')], 'YKS').map(b => b.id)).toEqual(['ayt', 'tyt', 'lgs'])
})
