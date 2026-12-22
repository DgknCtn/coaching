import { describe, expect, it } from 'vitest'
import { parentBatchSummary, parentStatusBanner, type ParentBatchRow } from '../src/parent-status'

// VELİ ÜST BANDI (web-ux-plan V2): "1 gecikmiş ödev grubu" veliye bir şey
// anlatmıyordu; hangi iş, ne kadarı, kaç gündür gecikiyor?

const TODAY = new Date('2026-12-23T09:00:00+03:00')
const biology = { title: 'Biyoloji', tracking_mode: 'page' }
const physics = { title: 'Fizik Soru Bankası', tracking_mode: 'test' }
const items = (n: number, status: string, books: { title: string; tracking_mode: string } | null = biology) =>
  Array.from({ length: n }, () => ({ status, rejected_at: null, books }))
const batch = (due_date: string, homework_items: ParentBatchRow['homework_items'], title = '3. Ödev Planı'): ParentBatchRow => ({
  title,
  due_date,
  homework_items,
})
const banner = (rows: ParentBatchRow[]) => parentStatusBanner(parentBatchSummary(rows, TODAY), 1)

describe('veli üst bandı', () => {
  it('plan örneği: gönderilen 5 sayfa gecikme sayılmaz', () => {
    expect(banner([batch('2026-12-19', [...items(5, 'pending_approval'), ...items(19, 'pending')])])).toEqual({
      kind: 'overdue',
      title: 'Biyoloji ödevinin 19 sayfası 4 gündür gecikiyor.',
      more: [],
    })
  })

  it('birden çok kitap ayrı ayrı söylenir, en çok geciken önce', () => {
    expect(
      banner([
        batch('2026-12-21', [...items(3, 'pending', physics), ...items(12, 'pending')]),
        batch('2026-12-14', items(2, 'pending', physics)),
      ])
    ).toEqual({
      kind: 'overdue',
      title: 'Fizik Soru Bankası ödevinin 2 testi 9 gündür gecikiyor.',
      more: ['Biyoloji ödevinin 12 sayfası 2 gündür gecikiyor.', 'Fizik Soru Bankası ödevinin 3 testi 2 gündür gecikiyor.'],
    })
  })

  it('üçten fazlası sayıyla biter', () => {
    const b = banner(['2026-12-10', '2026-12-12', '2026-12-14', '2026-12-16', '2026-12-18'].map(d => batch(d, items(1, 'pending'))))
    expect(b.kind === 'overdue' && b.more).toEqual([
      'Biyoloji ödevinin 1 sayfası 11 gündür gecikiyor.',
      'Biyoloji ödevinin 1 sayfası 9 gündür gecikiyor.',
      '2 ödev daha gecikiyor.',
    ])
  })

  it('kitabı okunamayan iş ödevin adıyla söylenir', () => {
    expect(banner([batch('2026-12-22', items(2, 'pending', null), 'Hafta sonu')])).toMatchObject({
      title: 'Hafta sonu ödevinin 2 çalışması 1 gündür gecikiyor.',
    })
  })

  it('hepsi gönderilmişse gecikme yok; açık iş yalnız öğrenciden beklenendir', () => {
    const rows = [
      batch('2026-12-19', items(4, 'pending_approval')),
      batch('2026-12-28', items(4, 'pending')),
      batch('2026-12-01', items(4, 'completed')),
    ]
    expect(parentBatchSummary(rows, TODAY)).toEqual({ overdue: [], open: 1, total: 3 })
    expect(banner(rows)).toEqual({ kind: 'noOverdue', open: 1 })
  })
})
