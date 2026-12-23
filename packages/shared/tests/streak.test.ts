import { describe, expect, it } from 'vitest'
import { isStreakMilestone, streakText, workStreak, type StreakWork } from '../src/streak'

// 2026-12-21 pazartesi, 2026-12-23 çarşamba.
const TODAY = '2026-12-23'
const work = (givenOn: string, dueOn: string, deliveredOn: string | null = null): StreakWork => ({ givenOn, dueOn, deliveredOn })
/** Haftalık ödev: pazartesi verilir, pazar biter; her tarih bir teslim. */
const week = (monday: string, sunday: string, ...delivered: (string | null)[]) => delivered.map(d => work(monday, sunday, d))

describe('seri kuralları (mobil-ux-plan §8)', () => {
  it('günde bir teslim yeter; aynı günün ikinci teslimi sayıyı artırmaz', () => {
    const works = week('2026-12-21', '2026-12-27', '2026-12-21', '2026-12-22', '2026-12-22', '2026-12-23')
    expect(workStreak(works, TODAY)).toEqual({ current: 3, longest: 3 })
  })

  it('bugün henüz teslim yoksa seri kaybolmuş görünmez', () => {
    const works = week('2026-12-21', '2026-12-27', '2026-12-21', '2026-12-22', null)
    expect(workStreak(works, TODAY).current).toBe(2)
  })

  it('iş verilmeyen gün bozmaz', () => {
    // Ödev cuma bitti; hafta sonu açık iş yok, pazartesi yenisi verildi.
    const works = [
      ...week('2026-12-16', '2026-12-18', '2026-12-16', '2026-12-17', '2026-12-18'),
      ...week('2026-12-21', '2026-12-27', '2026-12-21', '2026-12-22', '2026-12-23'),
    ]
    expect(workStreak(works, TODAY)).toEqual({ current: 6, longest: 6 })
  })

  it('haftanın işini erken bitirenin serisi kalan günlerde bozulmaz', () => {
    const works = [...week('2026-12-14', '2026-12-20', '2026-12-14', '2026-12-15'), ...week('2026-12-21', '2026-12-27', '2026-12-21')]
    expect(workStreak(works, '2026-12-21').current).toBe(3)
  })

  it('haftada bir kaçan gün korunur, sayıya eklenmez', () => {
    // Çarşamba açık iş vardı, teslim yok.
    const works = week('2026-12-14', '2026-12-20', '2026-12-14', '2026-12-15', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20')
    expect(workStreak(works, '2026-12-20')).toEqual({ current: 6, longest: 6 })
  })

  it('aynı haftanın ikinci kaçan günü bozar; en uzun iz kalır', () => {
    const works = [...week('2026-12-14', '2026-12-20', '2026-12-14', '2026-12-15', '2026-12-16', '2026-12-18', '2026-12-20'), work('2026-12-14', '2026-12-20')]
    // Perşembe korunur, cumartesi bozar.
    expect(workStreak(works, '2026-12-20')).toEqual({ current: 1, longest: 4 })
  })

  it('her haftanın kendi koruması var', () => {
    const works = [
      ...week('2026-12-14', '2026-12-20', '2026-12-14', '2026-12-15', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20', null),
      ...week('2026-12-21', '2026-12-27', '2026-12-21', '2026-12-23', null),
    ]
    expect(workStreak(works, TODAY).current).toBe(8)
  })

  it('seri yokken boş geçen gün korumayı harcamaz', () => {
    // Pazartesi boş, salı ve çarşamba teslim, perşembe kaçtı, cuma teslim.
    const works = [...week('2026-12-14', '2026-12-20', '2026-12-15', '2026-12-16', '2026-12-18'), work('2026-12-14', '2026-12-20')]
    expect(workStreak(works, '2026-12-18').current).toBe(3)
  })

  it('son teslimi geçmiş iş sonraki günleri "kaçtı" saydırmaz', () => {
    const works = [...week('2026-12-14', '2026-12-16', '2026-12-14', '2026-12-15', '2026-12-16'), work('2026-12-14', '2026-12-16')]
    expect(workStreak(works, TODAY)).toEqual({ current: 3, longest: 3 })
  })

  it('teslim yoksa iz de yok', () => {
    expect(workStreak([work('2026-12-14', '2026-12-20')], TODAY)).toEqual({ current: 0, longest: 0 })
    expect(workStreak([], TODAY)).toEqual({ current: 0, longest: 0 })
  })

  it('dil kayıp korkusu kurmaz: bozulunca yeni iz ve en uzun iz', () => {
    expect(streakText({ current: 12, longest: 12 })).toBe('12 günlük iz')
    expect(streakText({ current: 0, longest: 12 })).toBe('Yeni bir iz başlıyor. En uzun izin 12 gün.')
    expect(streakText({ current: 0, longest: 0 })).toBeNull()
  })

  it('kilometre taşları: 3, 7, 14, 30, 60, 100', () => {
    expect([1, 3, 7, 8, 14, 30, 60, 99, 100].filter(isStreakMilestone)).toEqual([3, 7, 14, 30, 60, 100])
  })
})
