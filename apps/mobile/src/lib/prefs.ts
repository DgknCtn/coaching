import AsyncStorage from '@react-native-async-storage/async-storage'

// Kişisel veri İÇERMEYEN cihaz tercihleri. Oturum burada değil
// (large-secure-store).
const K = {
  onboarded: 'pref.onboarded.v1',
  biometric: 'pref.biometricLock.v1',
  workspace: 'pref.activeWorkspace.v1',
  welcome: 'pref.welcomeSeen.v1',
  setupHidden: 'pref.setupChecklistHidden.v1',
  tips: 'pref.tipsSeen.v1',
  dayDone: 'pref.dayDone.v1',
  approvals: 'pref.approvals.v1',
  reviewAsked: 'pref.reviewAsked.v1',
  planCard: 'pref.planCardHidden.v1',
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
  // İlk kullanım (mobile-app-plan §4.4): bir kez gösterilir, profilde tekrar açılır.
  welcomeSeen: () => getBool(K.welcome),
  setWelcomeSeen: (v: boolean) => setBool(K.welcome, v),
  setupHidden: () => getBool(K.setupHidden),
  setSetupHidden: (v: boolean) => setBool(K.setupHidden, v),
  tipsSeen: () => getBool(K.tips),
  setTipsSeen: (v: boolean) => setBool(K.tips, v),
  /** "Gün bitti" en son hangi öğrencide, hangi gün gösterildi (günde bir kez). */
  dayDone: () => AsyncStorage.getItem(K.dayDone),
  setDayDone: (key: string) => AsyncStorage.setItem(K.dayDone, key),
  /** Değerlendirme isteği (lib/store-review). */
  approvals: async () => Number((await AsyncStorage.getItem(K.approvals)) ?? 0),
  setApprovals: (n: number) => AsyncStorage.setItem(K.approvals, String(n)),
  planCardHidden: () => getBool(K.planCard),
  setPlanCardHidden: (v: boolean) => setBool(K.planCard, v),
  reviewAsked: () => getBool(K.reviewAsked),
  setReviewAsked: (v: boolean) => setBool(K.reviewAsked, v),
}
