// Telefonda saklanan sorgu sonuçları uygulama sürümüne bağlıdır: yeni sürüm
// eski biçimde saklanmış veriyi okumaya çalışıp ekranda çökmesin.
const mockApp = { nativeApplicationVersion: '1.2.0', nativeBuildVersion: '14' }
const mockUpdates: { updateId: string | null } = { updateId: null }
jest.mock('expo-application', () => mockApp)
jest.mock('expo-updates', () => mockUpdates)

const version = () => {
  let v = ''
  jest.isolateModules(() => {
    v = jest.requireActual('@/lib/cache-version').CACHE_VERSION
  })
  return v
}

test('mağaza sürümü ya da havadan güncelleme değişince saklanan veri geçersiz', () => {
  const first = version()
  expect(version()).toBe(first)
  mockApp.nativeBuildVersion = '15'
  const second = version()
  expect(second).not.toBe(first)
  mockUpdates.updateId = 'guncelleme-1'
  expect(version()).not.toBe(second)
})
