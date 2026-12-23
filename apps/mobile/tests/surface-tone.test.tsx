import type { ReactNode } from 'react'
import { render } from '@testing-library/react-native'
import { brandColors, colors } from '@iz/shared/design-tokens'
import RootLayout from '@/app/_layout'
import { useTheme } from '@/theme/tokens'

// ZEMİN ROLDEN GELİR (docs/mobil-ux-plan.md §3): girişten önce ve öğrencide
// krem, öğretmen ve velide nötr. Yığının ve gezinmenin zemini ekranınkiyle
// aynı olmalı, yoksa ekran geçişinde araya başka renk giriyor.
const mockSeen: Record<string, string> = {}
let mockState: unknown
const mockTheme = useTheme
// Bildirim biçimi yukarı taşınır: sahteler içe aktarma sırasında kurulur.
function mockPass({ children }: { children: ReactNode }) {
  return children
}

jest.mock('expo-router', () => {
  const Stack = ({ screenOptions, children }: { screenOptions: { contentStyle: { backgroundColor: string } }; children: ReactNode }) => {
    mockSeen.stack = screenOptions.contentStyle.backgroundColor
    mockSeen.screen = mockTheme().c.background
    return children
  }
  const base = { dark: false, colors: {} }
  return {
    DarkTheme: base,
    DefaultTheme: base,
    Stack: Object.assign(Stack, { Protected: mockPass, Screen: () => null }),
    ThemeProvider: ({ value, children }: { value: { colors: { background: string } }; children: ReactNode }) => {
      mockSeen.navigation = value.colors.background
      return children
    },
  }
})
jest.mock('expo-splash-screen', () => ({ preventAutoHideAsync: jest.fn(), hideAsync: jest.fn() }))
jest.mock('expo-status-bar', () => ({ StatusBar: () => null }))
jest.mock('@/auth/session', () => ({ AuthProvider: mockPass, useAuth: () => ({ state: mockState }) }))
jest.mock('@/features/biometric-lock', () => ({ BiometricLock: mockPass }))
jest.mock('@/features/version-gate', () => ({ VersionGate: mockPass }))
jest.mock('@/features/inbox', () => ({ useBadgeSync: jest.fn() }))
jest.mock('@/features/error-screen', () => ({ ErrorScreen: () => null }))
jest.mock('@/features/role-stack', () => ({ useHeaderOptions: () => ({}) }))
jest.mock('@/lib/admin-mode', () => ({ adminPanelOpen: () => false, useAdminMode: () => false }))
jest.mock('@/lib/onboarding', () => ({ useOnboarded: () => true }))
jest.mock('@/lib/open-route', () => ({ openRoute: jest.fn() }))
jest.mock('@/lib/query', () => ({ QueryProvider: mockPass }))
jest.mock('@/lib/sentry', () => ({ initSentry: jest.fn(), sentryEnabled: false }))

const signedIn = (area: string) => ({ status: 'signedIn', access: { kind: 'ok', area } })

test.each([
  ['girişten önce', { status: 'signedOut' }, brandColors.light.canvasWarm],
  ['öğrenci', signedIn('student'), brandColors.light.canvasWarm],
  ['öğretmen', signedIn('teacher'), colors.light.background],
  ['veli', signedIn('parent'), colors.light.background],
])('%s: ekran, yığın ve gezinme aynı zeminde', async (_, state, background) => {
  mockState = state
  await render(<RootLayout />)
  expect(mockSeen).toEqual({ screen: background, stack: background, navigation: background })
})
