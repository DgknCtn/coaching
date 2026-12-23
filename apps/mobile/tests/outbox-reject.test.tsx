import { renderHook, waitFor } from '@testing-library/react-native'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'

// Çevrimdışı "Bitti" ekranda hemen görünür. Bağlantı gelince sunucu
// reddederse ekran da eski hâline dönmeli; yoksa olmamış iş bitmiş durur.
const mockSubmit = jest.fn()
jest.mock('@/lib/supabase', () => ({ supabase: {} }))
jest.mock('@iz/shared/services/student-haftam', () => ({ submitWorkItems: (...a: unknown[]) => mockSubmit(...a) }))
const mockToast = { success: jest.fn(), error: jest.fn() }
jest.mock('@/ui/toast', () => ({
  toast: { success: (m: string) => mockToast.success(m), error: (m: string) => mockToast.error(m) },
}))
import { outbox, useOutboxSync, workOp } from '@/student/outbox-sync'

test('kuyruktaki iş reddedilince haftanın verisi yenilenir', async () => {
  mockSubmit.mockResolvedValue({ error: 'Bu çalışma artık açık değil.' })
  await outbox.enqueue(workOp('stu-1', ['i1'], 'Türev, test 1'))
  const qc = new QueryClient()
  const refresh = jest.spyOn(qc, 'invalidateQueries')
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  await renderHook(() => useOutboxSync('stu-1'), { wrapper })
  await waitFor(() => expect(mockToast.error).toHaveBeenCalledWith('Türev, test 1: Bu çalışma artık açık değil.'))
  await waitFor(() => expect(refresh).toHaveBeenCalledWith({ queryKey: ['student'] }))
  expect(mockToast.success).not.toHaveBeenCalled()
})
