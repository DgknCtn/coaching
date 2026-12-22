import { fireEvent, render, screen } from '@testing-library/react-native'

// Öğretmenin öğrenci ekranı da ortak cümleyi kurar (web-ux-plan §2.0).
const books = { title: 'Biyoloji', tracking_mode: 'page' }
const item = (status: string) => ({ id: Math.random().toString(36), status, rejected_at: null, books })
const mockDetail = {
  student: { id: 's1', full_name: 'Deneme Öğrenci', grade_level: null, exam_type: null, status: 'active' },
  weekly: null,
  approvals: [],
  notes: [],
  homework: {
    activeFlowId: null,
    batches: [
      {
        id: 'b1',
        title: '3. Ödev Planı',
        due_date: '2020-12-19',
        status: 'active',
        weekly_flow_id: null,
        homework_items: [...Array.from({ length: 5 }, () => item('pending_approval')), ...Array.from({ length: 19 }, () => item('pending'))],
      },
    ],
  },
}
jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn() }, useLocalSearchParams: () => ({ id: 's1' }) }))
jest.mock('@/teacher/student-queries', () => {
  const idle = () => ({ mutate: jest.fn(), isPending: false })
  return {
    useStudentDetail: () => ({ data: mockDetail, isPending: false, isError: false, refetch: jest.fn() }),
    useAddNote: idle,
    usePinNote: idle,
    useDeleteNote: idle,
    useArchiveStudent: idle,
    useRestoreStudent: idle,
  }
})
jest.mock('@/teacher/approval-card', () => ({ GroupCard: () => null }))
jest.mock('@/features/web-only', () => ({ openWebPanel: jest.fn() }))
import StudentDetail from '@/app/(teacher)/ogrenci'

test('ödev satırı ne kadarının gönderildiğini, ne kadarının geciktiğini söyler', async () => {
  await render(<StudentDetail />)
  await fireEvent.press(screen.getByText('Ödevler'))
  expect(screen.getByText('3. Ödev Planı')).toBeTruthy()
  expect(screen.getByText("24 sayfanın 5'i gönderildi, onay bekliyor. 19 sayfa gecikti.")).toBeTruthy()
})
