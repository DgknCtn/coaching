import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { TodayCard } from '@/components/mistakes/today-card'
import { MetricRow } from '@/components/shared/metric-row'
import { buttonVariants } from '@/components/ui/button'

// W0b görsel turunda bulunan küçük kusurlar.

describe('çerçeveli düğme', () => {
  // Bağlantılar bu sınıfları doğrudan alır. İki kenar rengi birlikte gelirse
  // CSS sırası saydam olanı seçer ve çerçeve kaybolur.
  it('çerçeve rengini saydam olanla birlikte taşımaz', () => {
    const outline = buttonVariants({ variant: 'outline' }).split(' ')
    expect(outline).toContain('border-border')
    expect(outline).not.toContain('border-transparent')
  })
  it('öbür düğmelerin kenarı saydam kalır, boyları değişmez', () => {
    for (const variant of ['default', 'secondary', 'ghost', 'destructive', 'success', 'link'] as const)
      expect(buttonVariants({ variant }).split(' ')).toEqual(expect.arrayContaining(['border', 'border-transparent']))
  })
})

describe('sayaç şeridi', () => {
  it('satırı doldurmayan sayaçtan sonra gri hücre kalmaz', () => {
    const html = renderToStaticMarkup(createElement(MetricRow, { metrics: ['a', 'b', 'c'].map(label => ({ label, value: 1 })) }))
    expect(html).not.toContain('bg-border')
  })
})

describe('öğrencinin "bugün" kartları', () => {
  it('kenar menüsü açıkken daralan alanda alt alta iner', () => {
    const stats = { due: 2, week: [], reviewsToday: 0, reviewStreak: 0, questionsToday: 0, netToday: 0, accuracyToday: null, dayStreak: 0, questions7d: 0 }
    const html = renderToStaticMarkup(createElement(TodayCard, { stats, targets: { dailyReviews: 20, dailyQuestions: 100 } } as unknown as Parameters<typeof TodayCard>[0]))
    expect(html).toContain('@container')
    expect(html).not.toContain('md:grid-cols-2')
  })
})
