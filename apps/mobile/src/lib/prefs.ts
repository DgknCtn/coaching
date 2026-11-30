import AsyncStorage from '@react-native-async-storage/async-storage'

// Kişisel veri İÇERMEYEN cihaz tercihleri. Oturum burada değil
// (large-secure-store).
const K = {
  onboarded: 'pref.onboarded.v1',
  biometric: 'pref.biometricLock.v1',
  workspace: 'pref.activeWorkspace.v1',
}

async function getBool(key: string) {
  return (await AsyncStorage.getItem(key)) === '1'
}
async function setBool(key: string, value: boolean) {
  await AsyncStorage.setItem(key, value ? '1' : '0')
}

export const prefs = {
  onboarded: () => getBool(K.onboarded),
  setOnboarded: (v: boolean) => setBool(K.onboarded, v),
  biometricLock: () => getBool(K.biometric),
  setBiometricLock: (v: boolean) => setBool(K.biometric, v),
  activeWorkspace: () => AsyncStorage.getItem(K.workspace),
  setActiveWorkspace: (id: string | null) =>
    id ? AsyncStorage.setItem(K.workspace, id) : AsyncStorage.removeItem(K.workspace),
}
