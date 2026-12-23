import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { StudentBatch } from '@iz/shared/loaders/student-homework'

// HAFTAM AÇIK ÖDEVİ GİZLEMEZ (web-ux-plan O1): 19 sayfası teslim bekleyen
// öğrenciye "açık bir çalışma haftan yok" deniyordu.

const mocks = vi.hoisted(() => ({ view: null as unknown, batches: [] as unknown[], activeFlowId: null as string | null, streak: null as { current: number; longest: number } | null }))
vi.mock('@/app/(dashboard)/student/haftam/actions', () => ({}))
vi.mock('@/lib/workspace', () => ({ getStudentContext: async () => ({ supabase: {}, student: { id: 's1' }, workspaceId: 'w1' }) }))
vi.mock('@iz/shared/loaders/haftam', () => ({ loadHaftamView: async () => mocks.view }))
vi.mock('@iz/shared/loaders/student-progress', () => ({
  loadStudentProgress: async () => {
    if (!mocks.streak) throw new Error('okunamadı')
    return { streak: mocks.streak, acorns: 40, deliveredToday: false, weeks: [] }
  },
}))
vi.mock('@iz/shared/focus', async original => ({ ...(await original<typeof import('@iz/shared/focus')>()), loadFocusReport: async () => ({ available: false }) }))
vi.mock('@/app/(dashboard)/student/haftam/haftam-client', () => ({ HaftamClient: () => 'HAFTA PANOSU' }))
vi.mock('@iz/shared/loaders/student-homework', async original => ({
  ...(await original<object>()),
  loadStudentBatches: async () => ({ batches: mocks.batches, activeFlowId: mocks.activeFlowId }),
}))

const batch = (id: string, flow: string | null, status = 'pending'): StudentBatch => ({
  id,
  title: `Ödev ${id}`,
  description: null,
  due_date: '2020-01-01',
  status: 'active',
  weekly_flow_id: flow,
  homework_items: [9, 10].map(no => ({
    id: `${id}-${no}`,
    status,
    completed_at: null,
    teacher_note: null,
    rejected_at: null,
    submitted_at: null,
    book_id: 'k1',
    books: { title: 'Biyoloji', subject: null, tracking_mode: 'page' },
    book_sections: { id: 'b1', title: 'Sinir Sistemi', order_index: 1 },
    book_tests: { id: `t${no}`, title: `${no}. sayfa`, order_index: no, page_start: no },
  })),
})

async function page() {
  const { default: HaftamPage } = await import('@/app/(dashboard)/student/haftam/page')
  return renderToStaticMarkup(await HaftamPage())
}

beforeEach(() => Object.assign(mocks, { view: null, batches: [], activeFlowId: null, streak: null }))

describe('Haftam', () => {
  it('seri başlıkta; okunamazsa sayfa yine açılır, "0 gün" denmez', async () => {
    Object.assign(mocks, { view: {}, streak: { current: 6, longest: 9 } })
    expect(await page()).toContain('6 günlük iz')
    mocks.streak = null
    const out = await page()
    expect(out).toContain('HAFTA PANOSU')
    expect(out).not.toContain('günlük iz')
  })

  it('hafta açılmamış ama ödev varsa ödevi gösterir', async () => {
    mocks.batches = [batch('a', null)]
    const out = await page()
    expect(out).toContain('Haftaya bağlı olmayan ödevler')
    expect(out).toContain('Sinir Sistemi, sayfa 9–10')
    expect(out).toContain('Hepsini bitirdim')
    expect(out).not.toContain('açık bir çalışma haftan yok')
  })

  it('ödev de yoksa boş durum', async () => {
    mocks.batches = [batch('a', null, 'completed')]
    const out = await page()
    expect(out).toContain('Şu an açık bir çalışma haftan yok')
    expect(out).not.toContain('Haftaya bağlı olmayan ödevler')
    expect(decodeURIComponent(out)).toContain('/brand/mascot-')
  })

  it('hafta açıkken haftanın dışındakiler panonun altında durur, haftanınkiler tekrar edilmez', async () => {
    Object.assign(mocks, { view: {}, activeFlowId: 'f1', batches: [batch('ici', 'f1'), batch('disi', 'eski')] })
    const out = await page()
    expect(out.indexOf('HAFTA PANOSU')).toBeGreaterThan(-1)
    expect(out.indexOf('Haftaya bağlı olmayan ödevler')).toBeGreaterThan(out.indexOf('HAFTA PANOSU'))
    expect(out).toContain('Ödev disi')
    expect(out).not.toContain('Ödev ici')
  })
})
