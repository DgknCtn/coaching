import type { ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react-native'

// Hata Defteri yükleyicisi hata durumunda null döner (web sözleşmesi).
// Mobilde null, çevrimdışıyken bile "Hata Defteri şu an kullanılamıyor"
// gibi görünüyordu; artık sorgu hatası olur ve ekran "yüklenemedi,
// bağlantını kontrol et" + Tekrar dene gösterir (queryFallback).
let mockResult: unknown = null
jest.mock('@iz/shared/mistakes/load', () => ({
  loadMistakeData: async () => mockResult,
  loadMistakeFormOptions: async () => null,
}))
jest.mock('@/lib/supabase', () => ({ supabase: {} }))
jest.mock('@/student/use-student', () => ({ useStudent: () => ({ data: { studentId: 's1', workspaceId: 'w1' } }) }))
jest.mock('@/student/outbox-sync', () => ({ enqueueAndFlush: jest.fn(), mistakeOp: jest.fn() }))
jest.mock('@/ui/toast', () => ({ toast: { success: jest.fn(), error: jest.fn() } }))
import { useMistakes } from '@/student/mistake-queries'

// Test başına tek istemci (her çizimde yenisi kurulmasın); sonra temizlenir,
// açık zamanlayıcı kalmaz ve jest süreci kapanabilir.
let client: QueryClient
beforeEach(() => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } })
})
afterEach(() => client.clear())
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>

test('yükleyici null dönerse sorgu hata olur (boş veri sayılmaz)', async () => {
  mockResult = null
  const { result } = await renderHook(() => useMistakes(), { wrapper })
  await waitFor(() => expect(result.current.isError).toBe(true))
  expect(result.current.data).toBeUndefined()
})

test('veri gelirse olduğu gibi döner', async () => {
  mockResult = { mistakes: [] }
  const { result } = await renderHook(() => useMistakes(), { wrapper })
  await waitFor(() => expect(result.current.isSuccess).toBe(true))
  expect(result.current.data).toEqual({ mistakes: [] })
})
