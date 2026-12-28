import { describe, expect, it, vi } from 'vitest'
import { parseBookOutline } from '@/lib/book-import'
import { planResult, planResultLine } from '@/lib/homework-plan'
import { compareForReview, reviewCourseName, reviewCourses, type ReviewItem } from '@/lib/homework-review-order'
import { readRepo } from './helpers/repo'

describe('D1 · eski hafta', () => {
  const r = planResult([{ status: 'completed' }, { status: 'cancelled', carriedToItemId: 'x' }, { status: 'cancelled', carriedToItemId: 'y' }])
  const now = new Date('2026-12-28T12:00:00+03:00')
  it('teslimi geçmişse "zamanında yapılmadı"', () => expect(planResultLine(r, '2026-12-26T18:00:00+03:00', now)).toContain('2 zamanında yapılmadı'))
  it('teslimi geçmemişse "devredildi"', () => expect(planResultLine(r, '2026-12-30T18:00:00+03:00', now)).toContain('2 devredildi'))
})

describe('D4 · ödev kontrolünün sırası', () => {
  const scopes = [
    { id: 'mat', name: 'TYT Matematik', levelExam: 'TYT' },
    { id: 'fiz', name: 'TYT Fizik', levelExam: 'TYT' },
  ]
  const item = (scopeId: string | null, bookId: string, section: number, unit: number): ReviewItem => ({
    scopeId, subject: 'Tarih', bookId, bookTitle: bookId, sectionOrderIndex: section, unitOrderIndex: unit,
  })
  const items = [item(null, 'Z', 1, 1), item('fiz', 'F', 1, 1), item('mat', 'B', 1, 2), item('mat', 'A', 2, 1), item('mat', 'B', 1, 1), item('mat', 'A', 1, 9)]
  const order = (layout: Map<string, { col: number | null; pos: number | null }>) => {
    const courses = reviewCourses(scopes, layout)
    return [...items].sort(compareForReview(courses)).map(i => `${i.bookId}${i.sectionOrderIndex}.${i.unitOrderIndex}`)
  }
  it('ders, kitap, konu, test; kitaplar iç içe geçmez', () => {
    expect(order(new Map())).toEqual(['A1.9', 'A2.1', 'B1.1', 'B1.2', 'F1.1', 'Z1.1'])
  })
  it('Dersler sekmesindeki sıra geçerlidir', () => {
    expect(order(new Map([['fiz', { col: 0, pos: 0 }], ['mat', { col: 0, pos: 1 }]]))[0]).toBe('F1.1')
  })
  it('dersi olmayan kitap kendi ders adıyla durur', () => expect(reviewCourseName(items[0], new Map())).toBe('Tarih'))
})

describe('D8 · içe aktarmada sınıf numarası', () => {
  const titles = (text: string) => parseBookOutline(text).chapters.map(c => c.title)
  it('"10. Sınıf" ve "1. Tema" başındaki sayı kalır', () => {
    expect(titles('10. Sınıf · 1. Tema: Geometrik Şekiller\nAçılar 1-3\n2. Tema: Sayılar\nBölme 4-6')).toEqual(['10. Sınıf · 1. Tema: Geometrik Şekiller', '2. Tema: Sayılar'])
  })
  it('sıra numarası yine atılır', () => expect(titles('3) Kümeler\nAçılar 1-3')).toEqual(['Kümeler']))
})

describe('206 · geri alma', () => {
  const sql = readRepo('supabase/migrations/206_undo_last_action.sql')
  it('günlük istemciye kapalı', () => {
    expect(sql).toContain('ALTER TABLE public.undo_journal ENABLE ROW LEVEL SECURITY')
    expect(sql).toMatch(/REVOKE ALL ON public\.undo_journal FROM PUBLIC, anon, authenticated/)
  })
  it('yalnız işlemi yapan koç geri alır', () => {
    expect(sql).toContain('profile_id <> v_profile')
    expect(sql).toMatch(/NOT public\.has_workspace_role\(w\.ws, ARRAY\['owner', 'teacher'\]\)/)
  })
})

describe('206 uygulanmadan önce', () => {
  it('işlem çalışır, "Geri al" gösterilmez', async () => {
    const rpc = vi.fn(async () => ({ data: null, error: { code: 'PGRST202' } }))
    vi.doMock('@/lib/supabase/server', () => ({ createClient: async () => ({ rpc }) }))
    const { undoableClient } = await import('@/lib/undo')
    expect(await (await undoableClient()).ready()).toBeUndefined()
  })
})
