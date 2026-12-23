import { Linking } from 'react-native'
import { fireEvent, render, screen } from '@testing-library/react-native'

// Öğretmenin öğrenci ekranı da ortak cümleyi kurar (web-ux-plan §2.0).
const books = { title: 'Biyoloji', tracking_mode: 'page' }
const item = (status: string) => ({ id: Math.random().toString(36), status, rejected_at: null, books })
const mockDetail = {
  student: { id: 's1', full_name: 'Deneme Öğrenci', grade_level: null, exam_type: 'YKS', status: 'active', phone: null as string | null, guardian_phone: null as string | null },
  weekly: null,
  approvals: [],
  notes: [] as unknown[],
  books: [{ book_id: 'k1', book_title: 'Biyoloji', subject: 'TYT Biyoloji', completion_percentage: 40 }],
  week: null,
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
const mockPush = jest.fn()
const mockNote = jest.fn()
let mockParentNotes: unknown[] | undefined
jest.mock('expo-router', () => ({ router: { push: (r: unknown) => mockPush(r), back: jest.fn() }, useLocalSearchParams: () => ({ id: 's1' }) }))
jest.mock('@/teacher/student-queries', () => {
  const idle = () => ({ mutate: mockNote, isPending: false })
  return {
    useStudentDetail: () => ({ data: mockDetail, isPending: false, isError: false, refetch: jest.fn() }),
    useAddNote: idle,
    useAddParentNote: idle,
    useDeleteParentNote: idle,
    useStudentParentNotes: () => ({ data: mockParentNotes }),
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

const open = (name: string | RegExp) => fireEvent.press(screen.getByRole('button', { name }))

test('tek ana düğme "Ödev ver"; seyrek işler menüde', async () => {
  await render(<StudentDetail />)
  await open('Ödev ver')
  expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/odev-ver', params: { id: 's1' } })
  expect(screen.queryByText('Giriş bilgileri')).toBeNull()
  await open('Diğer işlemler')
  await open('Giriş bilgileri')
  expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/ogrenci-erisim', params: { id: 's1' } })
})

test('WhatsApp yalnız kayıtlı numara varsa; önce öğrenci', async () => {
  const link = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined)
  const view = await render(<StudentDetail />)
  expect(screen.queryByRole('button', { name: /WhatsApp/ })).toBeNull()
  mockDetail.student.guardian_phone = '0532 111 22 33'
  await view.rerender(<StudentDetail />)
  await open("Velisine WhatsApp'tan yaz")
  expect(link).toHaveBeenLastCalledWith('https://wa.me/905321112233')
  mockDetail.student.phone = '0533 111 22 33'
  await view.rerender(<StudentDetail />)
  await open("WhatsApp'tan yaz")
  expect(link).toHaveBeenLastCalledWith('https://wa.me/905331112233')
})

test('kitaplar: ilerleme ve kitap ata', async () => {
  await render(<StudentDetail />)
  await fireEvent.press(screen.getByText('Kitaplar'))
  expect(screen.getByText('Biyoloji')).toBeTruthy()
  expect(screen.getByText('%40')).toBeTruthy()
  await open('Kitap ata')
  expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/kitap-ata', params: { id: 's1' } })
})

test('not eklemek ayrı sayfada; ekranda açık metin kutusu yok', async () => {
  await render(<StudentDetail />)
  await fireEvent.press(screen.getByText('Notlar'))
  expect(screen.queryByLabelText('Yeni not')).toBeNull()
  await open('Not ekle')
  await fireEvent.changeText(screen.getByLabelText('Yeni not'), 'Limit tekrar')
  await open('Notu ekle')
  expect(mockNote).toHaveBeenCalledWith({ studentId: 's1', text: 'Limit tekrar', pinned: false }, expect.anything())
})

test('veliye not ayrı bölümde ve ayrı düğmede; tablo yoksa bölüm yok', async () => {
  const view = await render(<StudentDetail />)
  await fireEvent.press(screen.getByText('Notlar'))
  expect(screen.queryByText('Veliye açık notlar')).toBeNull()
  mockParentNotes = [{ id: 'v1', note_text: 'Çok düzenliydi.', created_at: '2026-12-22T09:00:00Z' }]
  await view.rerender(<StudentDetail />)
  expect(screen.getByText('Veliye açık notlar')).toBeTruthy()
  await open('Veliye not yaz')
  await fireEvent.changeText(screen.getByLabelText('Veliye not'), 'Tebrikler')
  await open('Veliye gönder')
  expect(mockNote).toHaveBeenLastCalledWith({ studentId: 's1', text: 'Tebrikler' }, expect.anything())
})
