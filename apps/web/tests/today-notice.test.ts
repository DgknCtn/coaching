import { describe, expect, it } from 'vitest'
import { pickTodayNotice } from '@/lib/today-notice'

const none = { trialDaysLeft: null, quota: false, setup: false, staleOverdue: 0 }

describe('Bugün: aynı anda en çok bir uyarı (web-ux-plan §7.1)', () => {
  it('sıra: deneme bitiyor, kota, kurulum, diğer', () => {
    const all = { trialDaysLeft: 2, quota: true, setup: true, staleOverdue: 9 }
    expect(pickTodayNotice(all)).toBe('trial')
    expect(pickTodayNotice({ ...all, trialDaysLeft: null })).toBe('quota')
    expect(pickTodayNotice({ ...all, trialDaysLeft: null, quota: false })).toBe('setup')
    expect(pickTodayNotice({ ...none, staleOverdue: 9 })).toBe('stale')
    expect(pickTodayNotice(none)).toBeNull()
  })
  it('süresi bol deneme, yeni öğretmenin kurulum adımlarını gizlemez', () => {
    expect(pickTodayNotice({ ...none, trialDaysLeft: 6, setup: true })).toBe('setup')
    expect(pickTodayNotice({ ...none, trialDaysLeft: 6 })).toBe('trial')
  })
})
