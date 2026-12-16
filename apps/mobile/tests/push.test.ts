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

test('tercih olayları sunucudaki listeyle aynı (en son notification_preferences_event_check)', () => {
  const { readdirSync, readFileSync } = require('node:fs') as typeof import('node:fs')
  const { join } = require('node:path') as typeof import('node:path')
  const dir = join(__dirname, '../../../supabase/migrations')
  const checks = readdirSync(dir)
    .filter(f => f.endsWith('.sql'))
    .sort()
    .flatMap(f => [...readFileSync(join(dir, f), 'utf8').matchAll(/notification_preferences_event_check\s+CHECK \(event IN \(([^)]*)\)\)/g)].map(m => m[1]))
  const server = [...checks.at(-1)!.matchAll(/'([a-z_]+)'/g)].map(m => m[1]).sort()
  // Rol başına satır olabilir (ders hatırlatma öğretmende de öğrencide de).
  expect([...new Set(PUSH_EVENTS.map(e => e.event))].sort()).toEqual(server)
  expect(server).toContain('session_reminder')
})
