import { describe, expect, it } from 'vitest'
import { formatRelativeTime, moodLabel } from '@/lib/student-attention'

describe('formatRelativeTime', () => {
  const now = new Date('2026-08-18T12:00:00Z').getTime()

  it('hiç temas yoksa "Hiç" der', () => {
    expect(formatRelativeTime(null, now)).toBe('Hiç')
  })

  it('saat ve gün eşiklerini doğru seçer', () => {
    expect(formatRelativeTime('2026-08-18T11:30:00Z', now)).toBe('30 dk önce')
    expect(formatRelativeTime('2026-08-18T09:00:00Z', now)).toBe('3 saat önce')
    expect(formatRelativeTime('2026-08-16T12:00:00Z', now)).toBe('2 gün önce')
  })
})

describe('moodLabel', () => {
  it('bilinen ruh hâllerini Türkçeleştirir, bilinmeyeni olduğu gibi bırakır', () => {
    expect(moodLabel('zorlaniyorum')).toBe('Zorlanıyorum')
    expect(moodLabel(null)).toBe('—')
    expect(moodLabel('bilinmeyen')).toBe('bilinmeyen')
  })
})
