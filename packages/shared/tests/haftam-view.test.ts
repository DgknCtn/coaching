import { describe, expect, it } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { deliverWorks, loadHaftamView, moveWorks, updateTask } from '../src/loaders/haftam'

// HAFTANIN İZİ yükleyiciden hazır gelir: web ve mobil aynı günleri çizer.

const item = (id: string, planned: string | null, submitted: string | null) => ({
  id,
  status: submitted ? 'submitted' : 'pending',
  submitted_at: submitted,
  rejected_at: null,
  planned_for_date: planned,
  teacher_note: null,
  homework_batches: { id: 'b', title: 'Ödev', created_at: '2026-12-21T06:00:00Z' },
  books: { id: 'k', title: 'Paragraf', subject: 'Türkçe' },
  book_sections: { id: 's', title: 'Bölüm', order_index: 1 },
  book_tests: { title: `${id}. Test`, order_index: 1, page_start: null },
})

/** Tablo başına sabit yanıt; her zincir adımı kendini döndürür. */
function fakeDb(tables: Record<string, unknown>): SupabaseClient {
  return {
    from: (table: string) => {
      const chain: Record<string, unknown> = {}
      for (const m of ['select', 'eq', 'neq', 'in', 'not', 'gte', 'lte', 'order', 'maybeSingle', 'limit']) chain[m] = () => chain
      chain.then = (ok: (v: unknown) => unknown) => Promise.resolve({ data: tables[table] ?? [], error: null }).then(ok)
      return chain
    },
  } as unknown as SupabaseClient
}

const load = (items: unknown[]) =>
  loadHaftamView(
    fakeDb({ weekly_flows: { id: 'f', starts_at: '2026-12-21T06:00:00Z', due_at: '2026-12-24T17:00:00Z', due_source: 'anchor' }, homework_items: items }),
    { studentId: 's1', workspaceId: 'w1' },
    new Date('2026-12-23T09:00:00Z')
  )

describe('loadHaftamView', () => {
  it('izin günleri: planlanan güne sayılır, günü seçilmeden gönderilen gönderildiği güne', async () => {
    const view = await loadHaftamView(
      fakeDb({
        weekly_flows: { id: 'f', starts_at: '2026-12-21T06:00:00Z', due_at: '2026-12-24T17:00:00Z', due_source: 'anchor' },
        homework_items: [
          item('1', '2026-12-21', '2026-12-21T15:00:00Z'),
          item('2', '2026-12-21', null),
          // İstanbul'da 23 Aralık 00:30: gün UTC'ye göre değil yerel takvime göre.
          item('3', null, '2026-12-22T21:30:00Z'),
          item('4', null, null),
        ],
      }),
      { studentId: 's1', workspaceId: 'w1' },
      new Date('2026-12-23T09:00:00Z')
    )
    expect(view?.trail).toEqual([
      { date: '2026-12-21', total: 2, done: 1 },
      { date: '2026-12-22', total: 0, done: 0 },
      { date: '2026-12-23', total: 1, done: 1 },
      { date: '2026-12-24', total: 0, done: 0 },
    ])
  })

  it('kartta dersin adı var: ders şeridi ona göre boyanır', async () => {
    const view = await load([item('1', '2026-12-21', null), { ...item('2', null, null), books: null }])
    expect(view!.days[0].cards[0].subject).toBe('Türkçe')
    expect(view!.unplanned[0].subject).toBeNull()
  })
})

// Öğretmen haftayı kısaltınca son güne konmuş çalışma ekrandan kaybolmaz.
it('günü haftanın dışında kalan çalışma planlanmamışlara döner', async () => {
  const view = await load([item('1', '2026-12-26', null), item('2', '2026-12-26', '2026-12-22T10:00:00Z')])
  expect(view!.unplanned.flatMap(c => c.works).map(w => [w.id, w.plannedForDate])).toEqual([
    ['1', null],
    ['2', null],
  ])
  expect(view!.trail[1]).toEqual({ date: '2026-12-22', total: 1, done: 1 })
  expect(view!.distribution).toMatchObject({ planned: 0, unplanned: 2 })
})

// "Bitti"ye dokununca ekran sunucuyu beklemez: aynı görünüm cihazda ilerletilir.
describe('deliverWorks', () => {
  it('kart biter; günün, haftanın ve izin sayıları birlikte ilerler', async () => {
    const before = await load([item('1', '2026-12-23', null), item('2', '2026-12-23', null), item('3', null, null)])
    const after = deliverWorks(before!, ['1', '2'])
    expect(after.days[2].cards[0]).toMatchObject({ submitted: true, approved: false })
    expect(after.days[2].cards[0].works.every(w => w.submitted)).toBe(true)
    expect(after.days[2].delivered).toBe(2)
    expect([after.delivered, after.remaining]).toEqual([2, 1])
    expect(after.trail[2]).toEqual({ date: '2026-12-23', total: 2, done: 2 })
  })

  it('günü seçilmemiş iş bugüne yazılır; başka günün işi kendi gününü tamamlar', async () => {
    const before = await load([item('1', '2026-12-21', null), item('2', null, null)])
    const after = deliverWorks(before!, ['1', '2'])
    expect(after.trail[0]).toEqual({ date: '2026-12-21', total: 1, done: 1 })
    expect(after.trail[2]).toEqual({ date: '2026-12-23', total: 1, done: 1 })
    // Teslim günü bugündür: gün sayacı ikisini de bugüne yazar.
    expect(after.days[2].delivered).toBe(2)
    expect(after.unplanned[0].submitted).toBe(true)
  })

  it('aynı iş ikinci kez sayılmaz', async () => {
    const once = deliverWorks((await load([item('1', '2026-12-23', null)]))!, ['1'])
    expect(deliverWorks(once, ['1'])).toEqual(once)
  })
})

// Güne yerleştirme de beklemeden görünür.
describe('moveWorks', () => {
  it('iş yeni güne geçer; aynı bölümün kartına katılır', async () => {
    const before = await load([item('1', '2026-12-23', null), item('2', null, null), item('3', null, null)])
    const after = moveWorks(before!, ['2'], '2026-12-23')
    expect(after.days[2].cards).toHaveLength(1)
    expect(after.days[2].cards[0].works.map(w => w.id)).toEqual(['1', '2'])
    expect(after.days[2].planned).toBe(2)
    expect(after.trail[2]).toEqual({ date: '2026-12-23', total: 2, done: 0 })
    expect(after.unplanned[0].works.map(w => w.id)).toEqual(['3'])
    expect(after.distribution).toMatchObject({ planned: 2, unplanned: 1 })
  })

  it('plandan çıkan iş günsüzlere döner', async () => {
    const before = await load([item('1', '2026-12-23', null)])
    const after = moveWorks(before!, ['1'], null)
    expect(after.days[2].cards).toEqual([])
    expect(after.trail[2].total).toBe(0)
    expect(after.unplanned[0].works[0]).toMatchObject({ id: '1', plannedForDate: null })
  })

  it('başka günde biten iş taşınınca izde bitmiş kalır', async () => {
    const before = await load([item('1', '2026-12-22', '2026-12-22T10:00:00Z')])
    const after = moveWorks(before!, ['1'], '2026-12-23')
    expect(after.trail[1]).toEqual({ date: '2026-12-22', total: 0, done: 0 })
    expect(after.trail[2]).toEqual({ date: '2026-12-23', total: 1, done: 1 })
  })
})

describe('updateTask', () => {
  const task = (id: string, plannedForDate: string | null) => ({ id, plannedForDate, status: 'open', createdByRole: 'teacher' }) as never
  it('görev bulunduğu yerde değişir; günü değişince yeni güne geçer', async () => {
    const view = (await load([]))!
    view.days[2].tasks = [task('t1', '2026-12-23')]
    view.poolTasks = [task('t2', null)]
    expect(updateTask(view, 't1', { status: 'done' }).days[2].tasks).toMatchObject([{ id: 't1', status: 'done' }])
    const moved = updateTask(view, 't2', { plannedForDate: '2026-12-24' })
    expect(moved.poolTasks).toEqual([])
    expect(moved.days[3].tasks).toMatchObject([{ id: 't2' }])
    expect(updateTask(view, 't1', { plannedForDate: null }).poolTasks.map(t => t.id)).toEqual(['t2', 't1'])
  })
})

// İz ile günün listesi aynı işleri sayar: liste kitap işini de görevi de gösterir.
describe('izde akademik görevler', () => {
  const task = (id: string, plannedForDate: string | null, completedAt: string | null = null) =>
    ({ id, plannedForDate, completedAt, status: completedAt ? 'done' : 'open', createdByRole: 'teacher' }) as never

  it('görev de güne sayılır; bitince iz ilerler', async () => {
    const view = (await load([item('1', '2026-12-23', null)]))!
    const withTasks = updateTask({ ...view, poolTasks: [task('t', null)] }, 't', { plannedForDate: '2026-12-23' })
    expect(withTasks.trail[2]).toEqual({ date: '2026-12-23', total: 2, done: 0 })
    const done = updateTask(withTasks, 't', { status: 'done', completedAt: '2026-12-23T10:00:00Z' })
    expect(done.trail[2]).toEqual({ date: '2026-12-23', total: 2, done: 1 })
    expect(deliverWorks(done, ['1']).trail[2]).toEqual({ date: '2026-12-23', total: 2, done: 2 })
    expect(moveWorks(done, ['1'], null).trail[2]).toEqual({ date: '2026-12-23', total: 1, done: 1 })
  })

  it('günsüz görev bittiği güne sayılır', async () => {
    const view = (await load([]))!
    const after = updateTask({ ...view, poolTasks: [task('t', null)] }, 't', { status: 'done', completedAt: '2026-12-22T21:30:00Z' })
    expect(after.trail.map(d => d.total)).toEqual([0, 0, 1, 0])
  })
})
