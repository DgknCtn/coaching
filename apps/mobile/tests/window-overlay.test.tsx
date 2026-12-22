import { Platform, View } from 'react-native'
import { act, render, screen, within } from '@testing-library/react-native'

// Alttan açılan form (iOS) kök görünümün ÜSTÜNDE ayrı bir katmandır. Uygulama
// kilidi kökte kalsaydı form açıkken telefonu eline alan içeriği görürdü.
jest.mock('react-native-screens', () => ({
  FullWindowOverlay: ({ children }: { children: React.ReactNode }) => {
    const { View: V } = jest.requireActual('react-native')
    return <V testID="pencere">{children}</V>
  },
}))
jest.mock('expo-local-authentication', () => ({
  hasHardwareAsync: async () => true,
  isEnrolledAsync: async () => true,
  authenticateAsync: async () => ({ success: false }),
}))
jest.mock('@/auth/session', () => ({ useAuth: () => ({ state: { status: 'signedIn', isAdmin: true }, signOut: jest.fn() }) }))
import { BiometricLock } from '@/features/biometric-lock'
import { ToastHost, toast } from '@/ui/toast'

const os = Platform.OS
afterEach(() => {
  Platform.OS = os
})

test('kilit ve bildirim balonu iOS\'ta bütün pencerenin üstünde çizilir', async () => {
  await render(
    <BiometricLock>
      <ToastHost />
    </BiometricLock>
  )
  const lock = await screen.findByText('İZ kilitli')
  expect(lock).toBeTruthy()
  await act(async () => toast.success('Kaydedildi'))
  const windows = screen.getAllByTestId('pencere', { includeHiddenElements: true })
  expect(windows.some(w => within(w).queryByText('İZ kilitli'))).toBe(true)
  expect(windows.some(w => within(w).queryByText('Kaydedildi', { includeHiddenElements: true }))).toBe(true)
})

test('Android\'de ek katman yok (yalnız iOS\'ta geçerli)', async () => {
  Platform.OS = 'android'
  await render(
    <BiometricLock>
      <View />
    </BiometricLock>
  )
  expect(await screen.findByText('İZ kilitli')).toBeTruthy()
  expect(screen.queryByTestId('pencere')).toBeNull()
})
