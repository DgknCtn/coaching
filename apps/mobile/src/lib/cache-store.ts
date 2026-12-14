import AsyncStorage from '@react-native-async-storage/async-storage'
import * as SecureStore from 'expo-secure-store'
import { getRandomBytes } from 'expo-crypto'
import { createMMKV, type MMKV } from 'react-native-mmkv'

// ÖNBELLEK DEPOSU (mobile-app-plan §11, P0): sorgu önbelleği şifreli MMKV'de.
//
// AsyncStorage düz metin ve yavaş; MMKV hızlı ve AES-256 ile şifreli. Anahtar
// cihaza özel, rastgele, Keychain/Keystore'da (SecureStore). Dosya tek başına
// okunamaz. Anahtar kaybolursa (ör. Android yedekten dönüş) eski dosya
// çözülemez → silinir, önbellek boş başlar; önbellek yeniden üretilebilir veri.
//
// Finans ve özel notlar zaten `meta.persist = false` ile diske hiç yazılmaz.

const KEY_NAME = 'iz.cache.key'
const KEYCHAIN = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK }
const LEGACY_ASYNC_KEY = 'iz.query.v1'

let ready: Promise<MMKV> | null = null

function hex(bytes: Uint8Array): string {
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')
}

async function open(): Promise<MMKV> {
  let key = await SecureStore.getItemAsync(KEY_NAME, KEYCHAIN)
  const fresh = !key
  if (!key) {
    // 16 bayt → 32 hex karakter = AES-256 anahtar sınırı (32 bayt).
    key = hex(getRandomBytes(16))
    await SecureStore.setItemAsync(KEY_NAME, key, KEYCHAIN)
  }
  const store = createMMKV({ id: 'iz-cache', encryptionKey: key, encryptionType: 'AES-256' })
  // Yeni anahtarla eski (çözülemeyen) dosya kalmasın.
  if (fresh) store.clearAll()
  // AsyncStorage'daki eski düz metin önbellek bir kez silinir.
  void AsyncStorage.removeItem(LEGACY_ASYNC_KEY).catch(() => {})
  return store
}

function store(): Promise<MMKV> {
  ready ??= open()
  return ready
}

/** TanStack persister'ın beklediği AsyncStorage benzeri arayüz. */
export const cacheStore = {
  async getItem(key: string): Promise<string | null> {
    try {
      return (await store()).getString(key) ?? null
    } catch {
      return null
    }
  },
  async setItem(key: string, value: string): Promise<void> {
    try {
      ;(await store()).set(key, value)
    } catch {
      // Yazılamazsa önbellek yalnız bellekte kalır; uygulama çalışmaya devam eder.
    }
  },
  async removeItem(key: string): Promise<void> {
    try {
      ;(await store()).remove(key)
    } catch {
      // Yok sayılır.
    }
  },
}

/** Testler için: modül durumunu sıfırlar. */
export function resetCacheStoreForTests() {
  ready = null
}
