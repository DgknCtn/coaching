import AsyncStorage from '@react-native-async-storage/async-storage'
import * as SecureStore from 'expo-secure-store'
import { getRandomBytes } from 'expo-crypto'
import aesjs from 'aes-js'

// OTURUM DEPOSU (docs/mobile-plan.md §3.3, V-02).
//
// SecureStore büyük değerleri her iOS sürümünde güvenle saklamıyor
// (~2048 bayt sınırı görülmüş); Supabase oturumu bundan büyük olabilir.
// Supabase'in Expo rehberindeki yöntem: her anahtar için rastgele bir
// AES-256 anahtarı Keychain/Keystore'da (SecureStore), şifrelenmiş değer
// AsyncStorage'da. Biri tek başına işe yaramaz.
//
// Keychain erişimi AFTER_FIRST_UNLOCK: arka planda belirteç yenileme
// çalışabilsin; ilk kilit açılışından önce okunamaz.

const KEYCHAIN = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK }
const keyName = (key: string) => `k_${key.replace(/[^A-Za-z0-9._-]/g, '_')}`

async function encrypt(key: string, value: string): Promise<string> {
  const secret = getRandomBytes(256 / 8)
  const cipher = new aesjs.ModeOfOperation.ctr(secret, new aesjs.Counter(1))
  const bytes = cipher.encrypt(aesjs.utils.utf8.toBytes(value))
  await SecureStore.setItemAsync(keyName(key), aesjs.utils.hex.fromBytes(secret), KEYCHAIN)
  return aesjs.utils.hex.fromBytes(bytes)
}

async function decrypt(key: string, value: string): Promise<string | null> {
  const hex = await SecureStore.getItemAsync(keyName(key), KEYCHAIN)
  if (!hex) return null
  const cipher = new aesjs.ModeOfOperation.ctr(aesjs.utils.hex.toBytes(hex), new aesjs.Counter(1))
  return aesjs.utils.utf8.fromBytes(cipher.decrypt(aesjs.utils.hex.toBytes(value)))
}

export const largeSecureStore = {
  async getItem(key: string): Promise<string | null> {
    const encrypted = await AsyncStorage.getItem(key)
    if (!encrypted) return null
    try {
      return await decrypt(key, encrypted)
    } catch {
      return null
    }
  },
  async setItem(key: string, value: string): Promise<void> {
    await AsyncStorage.setItem(key, await encrypt(key, value))
  },
  async removeItem(key: string): Promise<void> {
    await AsyncStorage.removeItem(key)
    await SecureStore.deleteItemAsync(keyName(key), KEYCHAIN)
  },
}
