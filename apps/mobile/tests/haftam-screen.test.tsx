import { render, screen } from '@testing-library/react-native'

import type { StudentBatch } from '@iz/shared/loaders/student-homework'

// Haftam açık ödevi gizlemez (web-ux-plan O1): hafta açılmamışken teslim
// bekleyen ödev varsa "çalışma haftan yok" denmez.
let mockView: unknown = null
let mockHomework: { batches: StudentBatch[]; activeFlowId: string | null } = { batches: [], activeFlowId: null }
jest.mock('@/student/haftam-queries', () => ({
  useHaftam: () => ({ data: mockView, isPending: false, isError: false, refetch: jest.fn() }),
  useCompleteCard: () => ({ mutate: jest.fn(), isPending: false }),
  useUndoCard: () => ({ mutate: jest.fn(), isPending: false }),
}))
jest.mock('@/student/homework-queries', () => ({ useStudentHomework: () => ({ data: mockHomework, refetch: jest.fn() }) }))
jest.mock('@/student/haftam-parts', () => ({}))
jest.mock('@/student/outbox-sync', () => ({ usePendingWorkIds: () => new Set() }))
jest.mock('@/student/outbox-banner', () => ({ OutboxBanner: () => null }))
jest.mock('@/student/use-student', () => ({ useStudent: () => ({ data: { studentId: 's1', workspaceId: 'w1' } }) }))
jest.mock('@/features/notification-prompt', () => ({ NotificationPrompt: () => null }))
jest.mock('@/features/first-run', () => ({ StudentTips: () => null, WelcomeCard: () => null }))
import Haftam from '@/app/(student)/(student-tabs)/haftam'

const batch = (status: string): StudentBatch => ({
  id: 'odev',
  title: 'Biyoloji',
  description: null,
  due_date: '2020-01-01',
  status: 'active',
  weekly_flow_id: null,
  homework_items: [9, 10].map(no => ({
    id: String(no),
    status,
    completed_at: null,
    teacher_note: null,
    rejected_at: null,
    submitted_at: null,
    book_id: 'k1',
    books: { title: 'Biyoloji', subject: null, tracking_mode: 'page' },
    book_sections: { id: 'b1', title: 'Sinir Sistemi', order_index: 1 },
    book_tests: { id: `t${no}`, title: `${no}. sayfa`, order_index: no, page_start: no },
  })),
})

beforeEach(() => {
  mockView = null
  mockHomework = { batches: [], activeFlowId: null }
})

test('hafta açılmamış ama ödev varsa ödevi gösterir', async () => {
  mockHomework = { batches: [batch('pending')], activeFlowId: null }
  await render(<Haftam />)
  expect(screen.getByText('Haftaya bağlı olmayan ödevler')).toBeTruthy()
  expect(screen.getByText('Sinir Sistemi, sayfa 9–10')).toBeTruthy()
  expect(screen.queryByText('Şu an açık bir çalışma haftan yok')).toBeNull()
})

test('ödev de yoksa boş durum', async () => {
  mockHomework = { batches: [batch('completed')], activeFlowId: null }
  await render(<Haftam />)
  expect(screen.getByText('Şu an açık bir çalışma haftan yok')).toBeTruthy()
  expect(screen.queryByText('Haftaya bağlı olmayan ödevler')).toBeNull()
})
