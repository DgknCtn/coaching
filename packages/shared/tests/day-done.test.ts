import { describe, expect, it } from 'vitest'
import { dayDoneText } from '../src/day-done'

// GÜN BİTTİ (mobil-ux-plan §6.2): yalnız doğru veriyle kurulan bir cümle.

describe('dayDoneText', () => {
  it('sayı ve seri gerçek veriden gelir', () => {
    expect(dayDoneText(5, { current: 4, longest: 12 })).toEqual({ title: 'Bugünün işi bitti', message: '5 çalışma tamam. 4 günlük izin sürüyor.' })
  })
  it('kilometre taşında başlık seriyi söyler', () => {
    expect(dayDoneText(2, { current: 7, longest: 7 })).toEqual({ title: '7 günlük iz', message: 'Bugünün 2 çalışması da bitti.' })
    expect(dayDoneText(1, { current: 3, longest: 9 })).toEqual({ title: '3 günlük iz', message: 'Bugünün çalışması bitti.' })
  })
  it('seri yoksa ya da bilinmiyorsa ondan söz edilmez', () => {
    expect(dayDoneText(1, null)).toEqual({ title: 'Bugünün işi bitti', message: '1 çalışma tamam.' })
    expect(dayDoneText(3, { current: 1, longest: 1 }).message).toBe('3 çalışma tamam. İzin bugün başladı.')
  })
})
