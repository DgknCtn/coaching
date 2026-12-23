import { describe, expect, it } from 'vitest'
import { trailHead, trailNodes, trailPoints, trailSentence, trailSolidSegments, weekTrailDays, type TrailDay } from '../src/week-trail'

// HAFTANIN İZİ (web-ux-plan §8, mobil-ux-plan §3): üç rolde aynı hesap.
// 21.12.2026 pazartesi.

const DAYS = ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27']
const PERSEMBE = DAYS[3]
/** "3/3 2/2 1/3" → gün başına biten/toplam; "-" o gün iş yok. */
const week = (s: string): TrailDay[] =>
  s.split(' ').map((v, i) => {
    const [done, total] = v === '-' ? [0, 0] : v.split('/').map(Number)
    return { date: DAYS[i], done, total }
  })
const states = (days: TrailDay[], today: string) => trailNodes(days, today).map(n => n.state)

describe('trailNodes', () => {
  it('biten, bugün ve gelecek', () => {
    expect(states(week('3/3 2/2 2/2 1/3 0/2 0/1 -'), PERSEMBE)).toEqual(['done', 'done', 'done', 'today', 'ahead', 'ahead', 'ahead'])
  })
  it('geçmiş günde yarım kalan, hiç yapılmayan ve iş verilmeyen ayrılır', () => {
    expect(states(week('1/3 0/2 - 0/1 - - -'), PERSEMBE).slice(0, 3)).toEqual(['partial', 'missed', 'rest'])
  })
  it('bugün hepsi bitince biten olur, bugünün işareti kalır', () => {
    const today = trailNodes(week('- - - 3/3 - - -'), PERSEMBE)[3]
    expect(today).toMatchObject({ state: 'done', isToday: true })
  })
  it('erken biten yarın biten görünür', () => {
    expect(states(week('- - - 0/1 2/2 - -'), PERSEMBE)[4]).toBe('done')
  })
  it('gün adları tarihten gelir, hafta pazartesi başlamasa da', () => {
    expect(trailNodes([{ date: '2026-12-24', done: 0, total: 0 }, { date: '2026-12-27', done: 0, total: 0 }], PERSEMBE).map(n => [n.short, n.name])).toEqual([
      ['Per', 'perşembe'],
      ['Paz', 'pazar'],
    ])
  })
})

describe('trailSentence: ekran okuyucuya tek cümle', () => {
  it.each([
    ["3/3 2/2 2/2 1/3 0/2 0/1 -", "Pazartesi, salı, çarşamba bitti. Bugün perşembe, 3 çalışmanın 1'i tamam."],
    ['3/3 2/2 2/2 3/3 - - -', 'Pazartesi, salı, çarşamba bitti. Bugün perşembe, 3 çalışmanın hepsi tamam.'],
    ['3/3 - - 0/3 - - -', 'Pazartesi bitti. Bugün perşembe, 3 çalışma var.'],
    ['- - - 1/1 - - -', 'Bugün perşembe, 1 çalışma tamam.'],
    ['- - - 0/1 - - -', 'Bugün perşembe, 1 çalışma var.'],
    ['- - - - - - -', 'Bugün perşembe, planlı çalışma yok.'],
    ["2/2 2/4 0/3 0/2 - - -", "Pazartesi bitti. Salı 4 çalışmanın 2'si tamam. Çarşamba boş geçti. Bugün perşembe, 2 çalışma var."],
    ['0/2 0/1 0/3 0/2 - - -', 'Pazartesi, salı, çarşamba boş geçti. Bugün perşembe, 2 çalışma var.'],
  ])('%s', (s, expected) => {
    expect(trailSentence(week(s), PERSEMBE)).toBe(expected)
  })
  it('hafta bittiyse bugünden söz edilmez', () => {
    expect(trailSentence(week('1/1 1/1 1/1 1/1 1/1 1/1 1/1'), '2026-12-30')).toBe('Pazartesi, salı, çarşamba, perşembe, cuma, cumartesi, pazar bitti.')
  })
  it('hafta başlamadıysa başlangıç söylenir', () => {
    expect(trailSentence(week('0/2 - - - - - -'), '2026-12-19')).toBe('Hafta pazartesi başlıyor.')
  })
  it('gün yoksa boş', () => {
    expect(trailSentence([], PERSEMBE)).toBe('')
  })
})

describe('trailPoints: kıvrımlı yol', () => {
  it('her gün kendi sütununun ortasında; etiketler aynı sütunlara oturur', () => {
    const p = trailPoints(7, { width: 350, height: 92, inset: 20 })
    expect(p.map(q => q.x)).toEqual([25, 75, 125, 175, 225, 275, 325])
  })
  it('noktalar kutunun içinde kalır ve komşular aynı yükseklikte değildir', () => {
    for (const n of [1, 5, 7, 9]) {
      const p = trailPoints(n, { width: 350, height: 92, inset: 20 })
      expect(p).toHaveLength(n)
      for (const { y } of p) expect(y >= 20 && y <= 72).toBe(true)
      p.slice(1).forEach((q, i) => expect(q.y).not.toBe(p[i].y))
    }
  })
})

describe('izin dolu kısmı', () => {
  const solid = (s: string, today = PERSEMBE) => trailSolidSegments(trailNodes(week(s), today))
  it('bugüne kadar kesintisiz', () => {
    expect(solid('3/3 2/2 2/2 1/3 0/2 - -')).toEqual([0, 1, 2])
  })
  it('hiç yapılmayan günün iki yanında iz yok', () => {
    expect(solid('3/3 0/2 2/2 1/3 - - -')).toEqual([2])
  })
  it('iş verilmeyen gün izi bozmaz', () => {
    expect(solid('3/3 - 2/2 1/3 - - -')).toEqual([0, 1, 2])
  })
  it('bugün bitince iz yarına doğru uzar', () => {
    expect(trailHead(trailNodes(week('3/3 2/2 2/2 1/3 - - -'), PERSEMBE))).toEqual({ from: 3, reach: 0 })
    expect(trailHead(trailNodes(week('3/3 2/2 2/2 3/3 - - -'), PERSEMBE))).toEqual({ from: 3, reach: 0.5 })
  })
  it('son gün bitince uzayacak yer yok; hafta dışında baş yok', () => {
    expect(trailHead(trailNodes(week('- - - - - - 1/1'), DAYS[6]))).toEqual({ from: 6, reach: 0 })
    expect(trailHead(trailNodes(week('1/1 - - - - - -'), '2026-12-30'))).toBeNull()
  })
})

describe('weekTrailDays: çalışmalardan günler', () => {
  const work = (plannedForDate: string | null, deliveredOn: string | null) => ({ plannedForDate, deliveredOn })
  it('gününe planlanan işler o günün toplamı, gönderilenler biteni', () => {
    const days = weekTrailDays(DAYS, [work(DAYS[0], DAYS[0]), work(DAYS[0], DAYS[2]), work(DAYS[1], null)])
    expect(days.slice(0, 3)).toEqual([
      { date: DAYS[0], total: 2, done: 2 },
      { date: DAYS[1], total: 1, done: 0 },
      { date: DAYS[2], total: 0, done: 0 },
    ])
  })
  it('günü seçilmeden gönderilen iş, gönderildiği güne iz bırakır', () => {
    expect(weekTrailDays(DAYS, [work(null, DAYS[1])])[1]).toEqual({ date: DAYS[1], total: 1, done: 1 })
  })
  it('günü seçilmemiş ve gönderilmemiş iş hiçbir güne yazılmaz', () => {
    expect(weekTrailDays(DAYS, [work(null, null)]).every(d => d.total === 0)).toBe(true)
  })
  it('günü haftanın dışında kalan iş, gönderildiyse gönderildiği güne sayılır', () => {
    expect(weekTrailDays(DAYS, [work('2026-12-10', DAYS[2])])[2]).toEqual({ date: DAYS[2], total: 1, done: 1 })
  })
})
