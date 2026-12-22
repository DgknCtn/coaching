import { scrubBreadcrumb, scrubEvent, scrubText, scrubUrl } from '@/lib/sentry-scrub'

// Sentry'ye kişisel veri gitmez (docs/mobile-plan.md §4.3; öğrencilerin bir
// kısmı reşit değil): kullanıcı, e-posta, token, PIN, kimlik, sorgu, girdi.
const ID = '6a16d3e3-516b-4510-a61d-cb547415cd6c'

test('metinde e-posta, token, PIN ve kimlik maskelenir', () => {
  const t = scrubText(`ali@okul.com giriş yaptı pin=1234 Bearer abc.def öğrenci ${ID} eyJhbGciOiJIUzI1.eyJzdWIiOiIxMjM0NTY3.SflKxwRJSMeKKF2QT4fw`)
  expect(t).not.toMatch(/ali@okul\.com|1234|abc\.def|6a16d3e3|eyJhbGci/)
  expect(t).toContain('[e-posta]')
  expect(t).toContain('pin=[gizli]')
  expect(t).toContain('Bearer [token]')
  expect(t).toContain('[id]')
})

test('adresin sorgusu ve parçası atılır, yoldaki kimlik maskelenir', () => {
  expect(scrubUrl(`https://api.test/api/mobile/x/${ID}?email=a@b.co#k`)).toBe('https://api.test/api/mobile/x/[id]')
})

test('metin girişi breadcrumb\'ı düşer; ağ kaydında yalnız temiz adres ve durum kalır', () => {
  expect(scrubBreadcrumb({ category: 'ui.input', message: 'şifre yazıldı' })).toBeNull()
  expect(
    scrubBreadcrumb({ category: 'fetch', data: { url: `https://api.test/u/${ID}?q=1`, method: 'POST', status_code: 500, body: '{"pin":"1234"}' } })
  ).toEqual({ category: 'fetch', data: { url: 'https://api.test/u/[id]', method: 'POST', status_code: 500 } })
})

test('olaydan kullanıcı ve ek alanlar atılır, mesaj ve istisna temizlenir', () => {
  const out = scrubEvent({
    user: { id: ID, email: 'a@b.co' },
    extra: { form: { pin: '1234' } },
    message: 'a@b.co için hata',
    request: { url: 'https://api.test/x?token=abc' },
    exception: { values: [{ value: `öğrenci ${ID} bulunamadı` }] },
    breadcrumbs: [{ category: 'ui.input', message: 'x' }, { category: 'navigation', data: { from: `/o/${ID}`, to: '/b?x=1' } }],
  })
  expect(out.user).toEqual({ geo: {} })
  expect(out.extra).toBeUndefined()
  expect(out.message).toBe('[e-posta] için hata')
  expect(out.request).toEqual({ url: 'https://api.test/x' })
  expect(out.exception?.values?.[0].value).toBe('öğrenci [id] bulunamadı')
  expect(out.breadcrumbs).toEqual([{ category: 'navigation', data: { from: '/o/[id]', to: '/b' } }])
})
