jest.mock('@/lib/supabase', () => ({ supabase: { rpc: jest.fn() } }))
import { PUSH_EVENTS, routeFromNotification } from '@/lib/push'

// Bildirimdeki yol yalnız uygulama içi biçimdeyse izlenir: dış adres,
// şema ya da serbest parametre açılmaz.
test('bildirim yolu doğrulanır', () => {
  expect(routeFromNotification({ route: '/odevler' })).toBe('/odevler')
  expect(routeFromNotification({ route: '/destek-talep?id=11111111-1111-4111-8111-111111111111' })).toBe('/destek-talep?id=11111111-1111-4111-8111-111111111111')
  expect(routeFromNotification({ route: 'https://kotu.example' })).toBeNull()
  expect(routeFromNotification({ route: '//kotu.example' })).toBeNull()
  expect(routeFromNotification({ route: '/odevler?x=<script>' })).toBeNull()
  expect(routeFromNotification(null)).toBeNull()
})

test('tercih olayları (sunucu listesiyle eşliği web testinde: push-dispatch.test.ts)', () => {
  expect([...new Set(PUSH_EVENTS.map(e => e.event))].sort()).toEqual(
    ['homework_published', 'homework_reviewed', 'homework_submitted', 'parent_weekly', 'payment_notice', 'payment_received', 'review_due', 'session_reminder', 'support_reply'].sort()
  )
})
