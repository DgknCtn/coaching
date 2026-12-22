import { Slot, router } from 'expo-router'
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library'

// GİRİŞ BİLGİLERİ: PIN yalnız üretildiği anda görünür. Ekran yığında kalıp
// üstüne başkası açılınca (bildirime dokunmak gibi) geri dönüldüğünde PIN
// orada durmamalı.
const mockQuery = {
  data: {
    rows: [{ profile_id: 'p1', role: 'student', full_name: 'Ali Kaya', has_code: true, username: 'ali.kaya', active: true, locked: false }],
    requested: new Set<string>(),
    consentGiven: true,
    invites: [],
  },
  isPending: false,
  isError: false,
  fetchStatus: 'idle',
  refetch: jest.fn(),
}
type Done = { onSuccess: (r: unknown) => void }
jest.mock('@/teacher/access-queries', () => ({
  useStudentAccess: () => mockQuery,
  useAccessOp: () => ({
    isPending: false,
    mutate: (_body: unknown, o: Done) => o.onSuccess({ username: 'ali.kaya', pin: '482913', created: false }),
  }),
}))
jest.mock('@/teacher/student-queries', () => ({ useStudentDetail: () => ({ data: { student: { full_name: 'Ali Kaya' } } }) }))
import LoginInfo from '@/app/(teacher)/ogrenci-erisim'
import { RoleStack } from '@/features/role-stack'

const pin = () => screen.queryByText('482913', { includeHiddenElements: true })

test('PIN, üstüne başka ekran açılınca silinir; dönünce görünmez', async () => {
  await renderRouter(
    { _layout: () => <Slot />, '(teacher)/_layout': () => <RoleStack panel="teacher" />, '(teacher)/ogrenci-erisim': LoginInfo, '(teacher)/destek-talep': () => null },
    { initialUrl: '/ogrenci-erisim?id=s1' }
  )
  await fireEvent.press(screen.getByRole('button', { name: 'Yeni PIN' }))
  expect(pin()).toBeTruthy()
  await act(async () => router.push('/destek-talep?id=1'))
  expect(pin()).toBeNull()
  await act(async () => router.back())
  expect(screen.getByRole('button', { name: 'Yeni PIN' })).toBeTruthy()
  expect(pin()).toBeNull()
})
