import type { ErrorEvent } from '@sentry/nextjs'
import { describe, expect, it } from 'vitest'
import { scrubBreadcrumb, scrubEvent } from '@/lib/sentry/scrub'

// Süzgecin tarayıcıya özgü kısmı. Sunucudan çıkan kaydın tamamı
// sentry-server.test.ts'te, metin maskeleri @iz/shared'ın kendi testinde.
const ID = '6a16d3e3-516b-4510-a61d-cb547415cd6c'

describe('öncesinde ne oldu (breadcrumb)', () => {
  it('tıklama, yazma ve konsol kayıtları geçmez', () => {
    for (const category of ['ui.click', 'ui.input', 'console', undefined]) {
      expect(scrubBreadcrumb({ category, message: 'Ayşe Yılmaz' })).toBeNull()
    }
  })

  it('gezinme ve ağ isteğinden yalnız temiz adres, yöntem ve durum kalır', () => {
    const data = { url: `https://x.test/o/${ID}?q=1`, method: 'POST', status_code: 500, body: '{"pin":"1234"}' }
    expect(scrubBreadcrumb({ category: 'fetch', data })?.data).toEqual({
      url: 'https://x.test/o/[id]',
      method: 'POST',
      status_code: 500,
    })
    expect(scrubBreadcrumb({ category: 'navigation', data: { from: '/invite/k0d', to: '/b?x=1' } })?.data).toEqual({
      from: '/invite/[kod]',
      to: '/b',
    })
  })
})

describe('olay', () => {
  const frame = (filename: string) =>
    scrubEvent({ type: undefined, exception: { values: [{ stacktrace: { frames: [{ filename, vars: { ad: 'Ayşe' } }] } }] } }).exception
      ?.values?.[0].stacktrace?.frames?.[0]

  // Kaynak haritası bu adrese göre eşleşir; değişirse satır bilgisi kopar.
  it('derlenmiş dosyanın adresi aynen kalır, satır içi betiğinki maskelenir', () => {
    const chunk = 'https://x.test/_next/static/chunks/a-1b.js?dpl=dpl_1'
    expect(frame(chunk)?.filename).toBe(chunk)
    expect(frame(`https://x.test/ogrenci/${ID}?eposta=a@b.co`)?.filename).toBe('https://x.test/ogrenci/[id]')
    expect(frame(chunk)?.vars).toBeUndefined()
  })

  it('listede olmayan alan gitmez', () => {
    const event = {
      type: undefined,
      user: { id: ID },
      extra: { form: 'x' },
      server_name: 'x',
      ileride_eklenen_alan: 'Ayşe Yılmaz',
      contexts: { culture: { locale: 'tr' }, state: { ad: 'Ayşe' } },
    } as unknown as ErrorEvent
    expect(JSON.parse(JSON.stringify(scrubEvent(event)))).toEqual({ user: { geo: {} }, contexts: {} })
  })
})
