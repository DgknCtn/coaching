import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { StudentsTable, type DashboardRow } from '@/app/(dashboard)/teacher/students-table'

vi.mock('next/navigation', () => ({
  usePathname: () => '/teacher',
  useRouter: () => ({ replace: () => {} }),
  useSearchParams: () => new URLSearchParams(),
}))

const row = (over: Partial<DashboardRow>) => ({ id: 's1', name: 'Örnek Öğrenci', signals: [], ...over }) as DashboardRow

const htmlOf = (over: Partial<DashboardRow>) => renderToStaticMarkup(createElement(StudentsTable, { rows: [row(over)] }))

/** Tablodaki "3/3 %100" hücresinin sınıfları. */
const toneOf = (over: Partial<DashboardRow>) => htmlOf(over).match(/class="([^"]*)">\d+<span[^>]*>\/\d+</)?.[1]

describe('haftalık teslim oranının rengi', () => {
  it('hepsi teslim edildiyse durum ne olursa olsun yeşil', () => {
    const full = { weeklyTotal: 3, weeklySubmitted: 3, weeklyPercent: 100 }
    for (const status of ['yolunda', 'takip_et', 'geride', 'mudahale'] as const)
      expect(toneOf({ ...full, status })).toContain('text-success-foreground')
  })
  it('yeşil yazı soluklaştırılmaz, açık temada okunmuyor', () => {
    const cell = htmlOf({ weeklyTotal: 3, weeklySubmitted: 3, weeklyPercent: 100, status: 'yolunda' }).match(/>3<span.*?%100</)?.[0]
    expect(cell).toContain('/3')
    expect(cell).not.toContain('opacity-')
  })
  it('eksikse renk uyarı vermez; uyarı durum rozetinde', () => {
    const tone = toneOf({ weeklyTotal: 4, weeklySubmitted: 1, weeklyPercent: 25, status: 'mudahale' })
    expect(tone).toContain('tabular-nums')
    expect(tone).not.toMatch(/text-(success|warning|destructive)/)
  })
})
