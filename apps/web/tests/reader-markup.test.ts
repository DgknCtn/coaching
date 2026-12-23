import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { TodayCard } from '@/components/mistakes/today-card'

// EKRAN OKUYUCU: axe'ın öğrenci sayfasında bulduğu eksik.

it('öğrencinin günlük hedef çubuklarının adı var', () => {
  const stats = { due: 2, week: [], reviewsToday: 5, reviewStreak: 0, questionsToday: 40, netToday: 0, accuracyToday: null, dayStreak: 0, questions7d: 0 }
  const html = renderToStaticMarkup(createElement(TodayCard, { stats, targets: { dailyReviews: 20, dailyQuestions: 100 } } as unknown as Parameters<typeof TodayCard>[0]))
  const bars = html.match(/<div[^>]*role="progressbar"[^>]*>/g) ?? []
  expect(bars.map(b => b.match(/aria-label="([^"]*)"/)?.[1])).toEqual(['Günlük tekrar hedefi', 'Günlük soru hedefi'])
})
