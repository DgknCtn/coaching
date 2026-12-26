/// <reference types="jest" />
// Testlerde ağ ve yerel modüller sahte; ortam yalnız public değerler.
process.env.EXPO_PUBLIC_SUPABASE_URL = 'https://test.supabase.co'
process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY = 'test-anon-key'
process.env.EXPO_PUBLIC_API_URL = 'https://api.test'

jest.mock('expo-haptics', () => ({
  selectionAsync: jest.fn(),
  notificationAsync: jest.fn(),
  impactAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Error: 'error' },
}))
jest.mock('expo-store-review', () => ({ hasAction: jest.fn(async () => true), requestReview: jest.fn(async () => undefined) }))
jest.mock('expo-screen-capture', () => ({ usePreventScreenCapture: jest.fn() }))
jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn() }))
jest.mock('expo-symbols', () => ({ SymbolView: () => null }))
// Hareket: paketlerin kendi sahteleri. Animasyon beklenmez, son hâl çizilir.
jest.mock('react-native-worklets', () => require('react-native-worklets/src/mock'))
jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'))
// Ağ durumu: paketin kendi sahtesi (yerel modül yok).
jest.mock('@react-native-community/netinfo', () => require('@react-native-community/netinfo/jest/netinfo-mock.js'))
// Güvenli alan: paketin kendi sahtesi (gezinme çekirdeği de bağlamını kullanır).
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default)
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
)
jest.mock('expo-notifications', () => ({
  setNotificationHandler: jest.fn(),
  setNotificationChannelAsync: jest.fn(),
  getPermissionsAsync: jest.fn(async () => ({ granted: false, canAskAgain: true })),
  requestPermissionsAsync: jest.fn(async () => ({ granted: false, canAskAgain: true })),
  getExpoPushTokenAsync: jest.fn(),
  useLastNotificationResponse: jest.fn(() => null),
  setBadgeCountAsync: jest.fn(async () => true),
  setNotificationCategoryAsync: jest.fn(async () => null),
  AndroidImportance: { DEFAULT: 3, HIGH: 4 },
}))
// Şifreli MMKV (lib/cache-store.ts): testte bellek içi sahte depo.
jest.mock('react-native-mmkv', () => {
  const stores = new Map<string, Map<string, string>>()
  return {
    createMMKV: ({ id }: { id: string }) => {
      const m = stores.get(id) ?? new Map<string, string>()
      stores.set(id, m)
      return {
        getString: (k: string) => m.get(k),
        set: (k: string, v: string) => void m.set(k, v),
        remove: (k: string) => m.delete(k),
        clearAll: () => m.clear(),
      }
    },
  }
})
// Hareket kökü ve kaydırma (ui/swipeable-row).
require('react-native-gesture-handler/jestSetup')
// Reanimated tabanlı kaydırma testte çalışmaz (worklets yerel modül ister):
// içerik olduğu gibi çizilir; eylemler accessibilityActions ile sınanır.
jest.mock('react-native-gesture-handler/ReanimatedSwipeable', () => {
  const { View } = jest.requireActual('react-native')
  const Swipeable = ({ children }: { children: unknown }) => require('react').createElement(View, null, children)
  return { __esModule: true, default: Swipeable }
})

// Mağaza SDK'sı yerel modül: testte gerçek satın alma yok.
jest.mock('react-native-purchases', () => ({
  __esModule: true,
  default: {
    configure: jest.fn(),
    logIn: jest.fn(async () => ({})),
    getProducts: jest.fn(async () => []),
    purchaseStoreProduct: jest.fn(async () => ({})),
    restorePurchases: jest.fn(async () => ({})),
    showManageSubscriptions: jest.fn(async () => undefined),
  },
  PRODUCT_CATEGORY: { SUBSCRIPTION: 'SUBSCRIPTION' },
}))
