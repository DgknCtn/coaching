import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { planResult } from '@/lib/homework-plan'

// ÖĞRETMENİN ÖDEV LİSTESİ, öğrenci ve veliyle AYNI cümleyi kurar
// (web-ux-plan §2.0). Mini 06 kararı durur: planın VERİLEN toplamı devirle
// azalmaz, kapanış sonucu sonradan değişmez; ikisi "Plan sonucu"nda yazar.

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {} }) }))
vi.mock('@/app/(dashboard)/teacher/students/[studentId]/homework-actions', () => ({}))
vi.mock('@/app/(dashboard)/teacher/students/[studentId]/plan-actions-dialog', () => ({ PlanActionsDialog: () => null }))

import {
  PublishedHomeworkList,
  type PublishedBatch,
} from '@/app/(dashboard)/teacher/students/[studentId]/published-homework-list'

beforeEach(() => void vi.useFakeTimers({ now: new Date('2026-12-23T09:00:00+03:00') }))
afterEach(() => void vi.useRealTimers())

type Status = 'pending' | 'pending_approval' | 'completed'
const batch = (counts: Partial<Record<Status, number>>, o: Partial<PublishedBatch> = {}): PublishedBatch => {
  const items = Object.entries(counts).flatMap(([status, n]) =>
    Array.from({ length: n }, (_, i) => ({
      id: `${status}-${i}`,
      status,
      bookTitle: 'Biyoloji',
      trackingMode: 'page',
      sectionTitle: 'Sinir Sistemi',
      unitTitle: null,
      unitNumber: i + 1,
      submittedAt: null,
    }))
  )
  return {
    id: 'b1',
    title: '3. Ödev Planı',
    dueDate: '2026-12-19',
    dueAt: null,
    description: null,
    detail: [],
    status: 'active',
    weeklyFlowId: null,
    items,
    result: planResult(items),
    ...o,
  }
}
const plan = (status: 'open' | 'closed') =>
  ({ id: 'p1', planNo: 3, status, dueAt: '2026-12-19T20:59:00Z', closedAt: status === 'closed' ? '2026-12-20T10:00:00Z' : null }) as unknown as PublishedBatch['plan']
const text = (b: PublishedBatch) =>
  renderToStaticMarkup(h(PublishedHomeworkList, { studentId: 's1', activeFlowId: null, openWork: null, batches: [b] }))
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, ' ')

describe('yayınlanan ödevler', () => {
  it('ortak cümle; aynı sayılar ikinci kez yazılmaz', () => {
    const out = text(batch({ pending_approval: 5, pending: 19 }, { plan: plan('open') }))
    expect(out).toContain("24 sayfanın 5'i gönderildi, onay bekliyor. 19 sayfa gecikti.")
    expect(out).not.toContain('Plan sonucu')
    expect(out).not.toContain('0/24')
    expect(out).not.toContain('Teslim geçti · açık')
  })

  it('devir varsa planın verilen toplamı ayrıca yazılır', () => {
    const items = [
      ...Array.from({ length: 2 }, () => ({ status: 'completed' })),
      ...Array.from({ length: 2 }, () => ({ status: 'pending' })),
      ...Array.from({ length: 2 }, () => ({ status: 'cancelled', carriedToItemId: 'x' })),
    ]
    const out = text(batch({ completed: 2, pending: 2 }, { result: planResult(items) }))
    expect(out).toContain("4 sayfanın 2'si tamamlandı. 2 sayfa gecikti.")
    expect(out).toContain('Plan sonucu: 2/6 · %33,3 · 2 zamanında yapılmadı')
    expect(out).toContain('Kopyala')
  })

  it('kapanış sonucu, sonradan onaylanan işle değişmez', () => {
    const closing = planResult([...Array(5)].map(() => ({ status: 'pending_approval' })).concat([...Array(19)].map(() => ({ status: 'pending' }))))
    const out = text(batch({ completed: 5, pending: 19 }, { plan: plan('closed'), result: closing }))
    expect(out).toContain('Plan sonucu: 0/24 · %0 · 5 onay bekliyor')
    expect(out).toContain('Kapandı')
    expect(out).toContain("24 sayfanın 5'i tamamlandı. 19 sayfa gecikti.")
  })

  it('işi biten ama kapatılmayan plan söylenir', () => {
    expect(text(batch({ completed: 4 }, { plan: plan('open') }))).toContain('Teslim geçti · açık')
  })
})
