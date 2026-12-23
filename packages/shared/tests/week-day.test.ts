import { describe, expect, it } from 'vitest'
import type { AcademicTask } from '../src/academic-tasks'
import type { HaftamCard, HaftamDay } from '../src/haftam'
import { dayItems, isTodayDone, weekLine } from '../src/week-day'

// Seçili günün listesi (mobil-ux-plan §6.2) ile izin aynı işleri saydığı yer.

const TODAY = '2026-12-23'
const card = (id: string, extra: { submitted?: boolean; deliveredOn?: string | null; planned?: string | null } = {}): HaftamCard =>
  ({
    key: id,
    submitted: !!extra.submitted,
    works: [{ id, submitted: !!extra.submitted, deliveredOn: extra.deliveredOn ?? null, plannedForDate: extra.planned ?? null }],
  }) as unknown as HaftamCard
const task = (id: string, done: string | null = null): AcademicTask => ({ id, status: done ? 'done' : 'open', completedAt: done }) as unknown as AcademicTask
const day = (date: string, cards: HaftamCard[] = [], tasks: AcademicTask[] = []) => ({ date, cards, tasks }) as unknown as HaftamDay
const view = (extra: { days?: HaftamDay[]; unplanned?: HaftamCard[]; poolTasks?: AcademicTask[] } = {}) => ({
  today: TODAY,
  days: extra.days ?? [day('2026-12-22'), day(TODAY)],
  unplanned: extra.unplanned ?? [],
  poolTasks: extra.poolTasks ?? [],
})
const ids = (v: ReturnType<typeof dayItems>) => ({ open: [...v.open.cards.map(c => c.key), ...v.open.tasks.map(t => t.id)], done: [...v.done.cards.map(c => c.key), ...v.done.tasks.map(t => t.id)] })

describe('dayItems', () => {
  it('o güne konan işler: açıklar önde, bitenler ayrı', () => {
    const v = view({ days: [day(TODAY, [card('a', { submitted: true }), card('b'), card('c')], [task('t', '2026-12-22T10:00:00Z'), task('u')])] })
    expect(ids(dayItems(v, TODAY))).toEqual({ open: ['b', 'c', 'u'], done: ['a', 't'] })
  })

  it('günsüzken bitirilen iş, bitirildiği günün listesinde', () => {
    const v = view({
      unplanned: [card('dun', { submitted: true, deliveredOn: '2026-12-22' }), card('bugun', { submitted: true, deliveredOn: TODAY }), card('acik')],
      // İstanbul'da 23 Aralık 00:30.
      poolTasks: [task('g', '2026-12-22T21:30:00Z'), task('h')],
    })
    expect(ids(dayItems(v, '2026-12-22'))).toEqual({ open: [], done: ['dun'] })
    expect(ids(dayItems(v, TODAY))).toEqual({ open: [], done: ['bugun', 'g'] })
  })

  it('internet bekleyen iş bitmiştir; günsüzse bugünün listesinde', () => {
    const v = view({ days: [day('2026-12-22'), day(TODAY, [card('a')])], unplanned: [card('b')] })
    expect(ids(dayItems(v, TODAY, new Set(['a', 'b'])))).toEqual({ open: [], done: ['a', 'b'] })
    expect(ids(dayItems(v, '2026-12-22', new Set(['b'])))).toEqual({ open: [], done: [] })
  })
})

describe('isTodayDone', () => {
  it('bugüne iş konduysa onların hepsi bitince', () => {
    expect(isTodayDone(view({ days: [day(TODAY, [card('a', { submitted: true }), card('b')])] }))).toBe(false)
    expect(isTodayDone(view({ days: [day(TODAY, [card('a', { submitted: true }), card('b')])], unplanned: [card('c')] }), new Set(['b']))).toBe(true)
  })

  it('bugüne iş konmadıysa ancak haftada açık iş kalmayınca', () => {
    const one = card('a', { submitted: true, deliveredOn: TODAY })
    expect(isTodayDone(view({ unplanned: [one, card('b')] }))).toBe(false)
    expect(isTodayDone(view({ unplanned: [one], poolTasks: [task('t')] }))).toBe(false)
    expect(isTodayDone(view({ unplanned: [one], days: [day(TODAY), day('2026-12-24', [card('c')])] }))).toBe(false)
    expect(isTodayDone(view({ unplanned: [one] }))).toBe(true)
  })

  it('bugün hiç iş bitmediyse gün bitmiş sayılmaz', () => {
    expect(isTodayDone(view())).toBe(false)
    expect(isTodayDone(view({ unplanned: [card('a', { submitted: true, deliveredOn: '2026-12-22' })] }))).toBe(false)
  })
})

describe('weekLine', () => {
  const after = ['2026-12-24', '2026-12-25', '2026-12-26'].map(d => day(d))
  const done = (n: number) => Array.from({ length: n }, (_, i) => card(`b${i}`, { submitted: true, deliveredOn: '2026-12-22' }))
  const open = (n: number) => Array.from({ length: n }, (_, i) => card(`a${i}`))

  it('ne kadarı bitti ve kalan günlere bölünce günde kaç çalışma yeter', () => {
    expect(weekLine(view({ days: [day(TODAY), ...after], unplanned: [...done(7), ...open(5)] }))).toBe('7/12 çalışma bitti · günde 2 çalışma yeter')
    expect(weekLine(view({ days: [day(TODAY), ...after], unplanned: open(3) }))).toBe('0/3 çalışma bitti · günde 1 çalışma yeter')
  })
  it('görevler ve internet bekleyen işler de sayılır (liste ve iz gibi)', () => {
    const v = view({ days: [day(TODAY, [card('x')], [task('t', '2026-12-23T08:00:00Z')]), ...after], unplanned: open(1), poolTasks: [task('u')] })
    expect(weekLine(v)).toBe('1/4 çalışma bitti · günde 1 çalışma yeter')
    expect(weekLine(v, new Set(['x']))).toBe('2/4 çalışma bitti · günde 1 çalışma yeter')
  })
  it('bugünün işi bittiyse kalan iş sonraki günlere bölünür', () => {
    const v = view({ days: [day(TODAY, [card('x', { submitted: true, deliveredOn: TODAY })]), ...after], unplanned: open(4) })
    expect(weekLine(v)).toBe('1/5 çalışma bitti · günde 2 çalışma yeter')
  })
  it('son günde tempo yerine bugün kalan', () => {
    expect(weekLine(view({ unplanned: [...done(1), ...open(3)] }))).toBe('1/4 çalışma bitti · bugün 3 çalışma kaldı')
  })
  it('haftanın günleri geçtiyse tempo yazılmaz', () => {
    expect(weekLine(view({ days: [day('2026-12-21'), day('2026-12-22')], unplanned: open(2) }))).toBe('0/2 çalışma bitti')
  })
  it('hafta bitince tek söz; iş yoksa sayı da yok', () => {
    expect(weekLine(view({ unplanned: done(12) }))).toBe('Haftanın 12 çalışması da bitti')
    expect(weekLine(view({ unplanned: done(1) }))).toBe('Haftanın çalışması bitti')
    expect(weekLine(view())).toBe('Öğretmenin bu haftaya henüz çalışma eklemedi')
  })
})
