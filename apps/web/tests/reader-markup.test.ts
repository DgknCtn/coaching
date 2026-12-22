import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ParentNotebookCard } from '@/components/mistakes/parent-notebook-card'
import { TodayCard } from '@/components/mistakes/today-card'

// EKRAN OKUYUCU: axe'ın öğrenci ve veli sayfasında bulduğu iki eksik.

it('öğrencinin günlük hedef çubuklarının adı var', () => {
  const stats = { due: 2, week: [], reviewsToday: 5, reviewStreak: 0, questionsToday: 40, netToday: 0, accuracyToday: null, dayStreak: 0, questions7d: 0 }
  const html = renderToStaticMarkup(createElement(TodayCard, { stats, targets: { dailyReviews: 20, dailyQuestions: 100 } } as unknown as Parameters<typeof TodayCard>[0]))
  const bars = html.match(/<div[^>]*role="progressbar"[^>]*>/g) ?? []
  expect(bars.map(b => b.match(/aria-label="([^"]*)"/)?.[1])).toEqual(['Günlük tekrar hedefi', 'Günlük soru hedefi'])
})

describe('velinin soru çözümü sayaçları', () => {
  const summary = { questions_7d: 12, active_days_7d: 3, net_7d: 9.5, reviews_7d: 4, learned: 2, in_review: 1, top_reason: null }
  const html = renderToStaticMarkup(createElement(ParentNotebookCard, { summary } as unknown as Parameters<typeof ParentNotebookCard>[0]))
  it('önce sayacın adı, sonra değeri ve açıklaması okunur', () => {
    expect(html).toMatch(/<dt[^>]*>Çözülen soru<\/dt><dd[^>]*>12<\/dd><dd[^>]*>3 gün çalıştı<\/dd>/)
  })
  it('listede ad ve değer dışında öğe yoktur', () => {
    expect(html.match(/<dl[\s\S]*<\/dl>/)?.[0]).not.toContain('<p')
  })
})
