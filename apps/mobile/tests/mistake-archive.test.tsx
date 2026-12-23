import { act, renderHook, waitFor } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'

// Arşiv geri alınabilir: bildirimin "Geri al"ı kaydı deftere döndürür.
const mockArchived = jest.fn(async (..._a: unknown[]) => ({}))
jest.mock('@/lib/supabase', () => ({ supabase: {} }))
jest.mock('@/student/use-student', () => ({ useStudent: () => ({ data: { studentId: 's1', workspaceId: 'w' } }) }))
jest.mock('@iz/shared/services/student-mistakes', () => ({ setMistakeArchived: (...a: unknown[]) => mockArchived(...a) }))
const mockToast = { success: jest.fn(), error: jest.fn(), undo: jest.fn() }
jest.mock('@/ui/toast', () => ({
  toast: {
    success: (m: string) => mockToast.success(m),
    error: (m: string) => mockToast.error(m),
    undo: (m: string, back: () => void) => mockToast.undo(m, back),
  },
}))
import { useArchiveMistake } from '@/student/mistake-queries'

test('arşive taşı → geri al', async () => {
  const qc = new QueryClient()
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  const { result } = await renderHook(() => useArchiveMistake(), { wrapper })
  await act(async () => result.current.mutate('m1'))
  await waitFor(() => expect(mockToast.undo).toHaveBeenCalledWith('Arşive taşındı.', expect.any(Function)))
  expect(mockArchived).toHaveBeenLastCalledWith({}, { studentId: 's1', workspaceId: 'w' }, 'm1', true)
  await act(async () => mockToast.undo.mock.calls[0][1]())
  await waitFor(() => expect(mockArchived).toHaveBeenLastCalledWith({}, { studentId: 's1', workspaceId: 'w' }, 'm1', false))
})
