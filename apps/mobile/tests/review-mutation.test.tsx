import { act, renderHook } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'

// Tekrar cevabı önbellekte hemen işlenir: oturumdan çıkıp hemen yeniden giren
// aynı kartı ikinci kez cevaplayıp kutusunu iki kez artıramaz.
let mockFinish: (r: { error?: string }) => void
jest.mock('@/lib/supabase', () => ({ supabase: {} }))
jest.mock('@/student/use-student', () => ({ useStudent: () => ({ data: { studentId: 's1', workspaceId: 'w' } }) }))
jest.mock('@iz/shared/homework-status', () => ({ ...jest.requireActual('@iz/shared/homework-status'), todayDateString: () => '2026-12-23' }))
jest.mock('@iz/shared/services/student-mistakes', () => ({ reviewMistake: () => new Promise(r => (mockFinish = r)) }))
import { useReviewMistake } from '@/student/mistake-queries'

const KEY = ['student', 'mistakes', 's1']
const before = { id: 'm1', box: 2, status: 'review', next_review_on: '2026-12-22' }
async function setup() {
  const qc = new QueryClient()
  qc.setQueryData(KEY, { mistakes: [before], logs: [] })
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  const hook = await renderHook(() => useReviewMistake(), { wrapper })
  const first = () => qc.getQueryData<{ mistakes: unknown[] }>(KEY)!.mistakes[0]
  return { qc, hook, first }
}

test('hemen işlenir, hata olursa geri alınır', async () => {
  const { hook, first } = await setup()
  let sent!: Promise<unknown>
  await act(async () => void (sent = hook.result.current.mutateAsync({ id: 'm1', result: 'knew' }).catch(e => e.message)))
  expect(first()).toEqual({ ...before, box: 3, next_review_on: '2026-12-30' })
  await act(async () => mockFinish({ error: 'Kaydedilemedi' }))
  expect(await sent).toBe('Kaydedilemedi')
  expect(first()).toEqual(before)
})

test('oturum kapandıktan sonra biten kayıt ekranları yeniler', async () => {
  const { qc, hook } = await setup()
  await act(async () => void hook.result.current.mutateAsync({ id: 'm1', result: 'knew' }))
  await hook.unmount()
  const spy = jest.spyOn(qc, 'invalidateQueries')
  await act(async () => mockFinish({}))
  expect(spy).toHaveBeenCalledWith({ queryKey: ['student'] })
})
