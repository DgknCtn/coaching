import { fireEvent, render, screen } from '@testing-library/react-native'

// Soru girişi: çalışmanın sayfasından gelince ders ve kaynak dolu gelir;
// öğrenci yalnız sayıları girer.
const mockLog = jest.fn()
let mockParams: Record<string, string> = {}
let mockSubjects = [
  { id: 'tm', name: 'TYT Matematik' },
  { id: 'am', name: 'AYT Matematik' },
]
jest.mock('expo-router', () => ({ useLocalSearchParams: () => mockParams }))
jest.mock('@/student/use-student', () => ({ useStudent: () => ({ data: { studentId: 's1', workspaceId: 'w', examType: 'tyt_ayt' } }) }))
jest.mock('@/student/mistake-queries', () => ({
  useMistakes: () => ({ data: undefined }),
  useMistakeFormOptions: () => ({ data: { subjects: mockSubjects } }),
  useLogQuestions: () => ({ mutate: mockLog, isPending: false }),
  useDeleteQuestionLog: () => ({ mutate: jest.fn() }),
}))
import QuestionLog from '@/app/(student)/soru'

beforeEach(() => {
  mockLog.mockClear()
  mockParams = {}
})

test('çalışmadan gelince kaynak ve ders dolu', async () => {
  mockParams = { ders: 'Matematik', kaynak: 'AYT Matematik Soru Bankası' }
  await render(<QuestionLog />)
  expect(screen.getByLabelText('Kaynak (isteğe bağlı)').props.value).toBe('AYT Matematik Soru Bankası')
  expect(screen.getByRole('radio', { name: 'AYT Matematik' }).props.accessibilityState).toMatchObject({ checked: true })
})

test('ders kitaptan anlaşılmıyorsa seçim öğrencinin', async () => {
  mockParams = { ders: 'Matematik', kaynak: '345 Soru Bankası' }
  await render(<QuestionLog />)
  for (const r of screen.getAllByRole('radio')) expect(r.props.accessibilityState).not.toMatchObject({ checked: true, selected: true })
})

test('tanımlı ders yoksa dersin adı yazılı gelir', async () => {
  mockSubjects = []
  mockParams = { ders: 'Matematik', kaynak: '345 Soru Bankası' }
  await render(<QuestionLog />)
  expect(screen.getByLabelText('Ders adı').props.value).toBe('Matematik')
  await fireEvent.changeText(screen.getByLabelText('Doğru'), '12')
  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }))
  expect(mockLog.mock.calls[0][0]).toMatchObject({ subjectText: 'Matematik', sourceText: '345 Soru Bankası', correct: 12 })
})
