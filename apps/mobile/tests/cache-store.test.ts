// Önbellek şifreli MMKV'de; anahtar SecureStore'da bir kez üretilir.
const mockSecure = new Map<string, string>()
jest.mock('expo-secure-store', () => ({
  AFTER_FIRST_UNLOCK: 1,
  getItemAsync: jest.fn(async (k: string) => mockSecure.get(k) ?? null),
  setItemAsync: jest.fn(async (k: string, v: string) => void mockSecure.set(k, v)),
}))
jest.mock('expo-crypto', () => ({ getRandomBytes: (n: number) => new Uint8Array(n).fill(171) }))

import AsyncStorage from '@react-native-async-storage/async-storage'
import { cacheStore, resetCacheStoreForTests } from '@/lib/cache-store'

beforeEach(() => resetCacheStoreForTests())

test('yaz, oku, sil', async () => {
  await cacheStore.setItem('iz.query.v1', '{"a":1}')
  expect(await cacheStore.getItem('iz.query.v1')).toBe('{"a":1}')
  await cacheStore.removeItem('iz.query.v1')
  expect(await cacheStore.getItem('iz.query.v1')).toBeNull()
})

test('anahtar 32 karakter (AES-256) ve bir kez üretilir', async () => {
  await cacheStore.getItem('x')
  const key = mockSecure.get('iz.cache.key')
  expect(key).toHaveLength(32)
  resetCacheStoreForTests()
  await cacheStore.getItem('x')
  expect(mockSecure.get('iz.cache.key')).toBe(key)
})

test('eski düz metin AsyncStorage önbelleği silinir', async () => {
  await AsyncStorage.setItem('iz.query.v1', 'eski')
  mockSecure.clear()
  await cacheStore.getItem('x')
  await new Promise(r => setTimeout(r, 0))
  expect(await AsyncStorage.getItem('iz.query.v1')).toBeNull()
})
