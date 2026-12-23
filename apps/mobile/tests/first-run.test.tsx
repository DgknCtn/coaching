import { fireEvent, render, screen } from '@testing-library/react-native'
import AsyncStorage from '@react-native-async-storage/async-storage'

jest.mock('@/lib/supabase', () => ({ supabase: {} }))
jest.mock('@/teacher/calendar-queries', () => ({ useCalendarStatus: () => ({ data: null }) }))
jest.mock('@/teacher/use-teacher', () => ({ useTeacher: () => null }))
let mockArea = 'student'
jest.mock('@/auth/session', () => ({ useAuth: () => ({ state: { status: 'signedIn', access: { kind: 'ok', area: mockArea } } }) }))

import { setupSteps, StudentTips, STUDENT_TIPS, WelcomeCard } from '@/features/first-run'

beforeEach(() => AsyncStorage.clear())

test('kurulum adımları veriden', () => {
  const steps = setupSteps({ students: 2, books: 0, homework: 0, parents: 1 }, true)
  expect(steps.filter(s => s.done).map(s => s.key)).toEqual(['student', 'calendar', 'parent'])
  expect(setupSteps({ students: 0, books: 0, homework: 0, parents: 0 }, false).every(s => !s.done)).toBe(true)
})

test('kurulum adımları öğrenci kimliği isteyen ekranı kimliksiz açmaz', () => {
  const href = (k: string) => setupSteps({ students: 0, books: 0, homework: 0, parents: 0 }, false).find(s => s.key === k)?.href
  expect(href('student')).toBe('/ogrenci-duzenle')
  // /odev-ver `id` olmadan çalışmaz: önce öğrenci seçilir.
  expect(href('homework')).toBe('/ogrenciler?hedef=odev')
})

test('ipuçları üç adım, bitince bir daha görünmez', async () => {
  await render(<StudentTips />)
  expect(await screen.findByText(STUDENT_TIPS[0].title)).toBeTruthy()
  await fireEvent.press(screen.getByRole('button', { name: 'Sonraki' }))
  await fireEvent.press(screen.getByRole('button', { name: 'Sonraki' }))
  expect(screen.getByText(STUDENT_TIPS[2].title)).toBeTruthy()
  await fireEvent.press(screen.getByRole('button', { name: 'Anladım' }))
  expect(screen.queryByText(STUDENT_TIPS[2].title)).toBeNull()
  expect(await AsyncStorage.getItem('pref.tipsSeen.v1')).toBe('1')
})

test('hoş geldin kartı adıyla, kapatılınca kaydedilir', async () => {
  await render(<WelcomeCard name="Ayşe" body="Açıklama" />)
  expect(await screen.findByText('Hoş geldin, Ayşe')).toBeTruthy()
  await fireEvent.press(screen.getByRole('button', { name: 'Başlayalım' }))
  expect(screen.queryByText('Hoş geldin, Ayşe')).toBeNull()
  expect(await AsyncStorage.getItem('pref.welcomeSeen.v1')).toBe('1')
})

test('hoş geldin kartı veliye ve öğretmene "siz" der', async () => {
  mockArea = 'teacher'
  await render(<WelcomeCard name="Deniz" body="Açıklama" />)
  expect(await screen.findByText('Hoş geldiniz, Deniz')).toBeTruthy()
  mockArea = 'student'
})
